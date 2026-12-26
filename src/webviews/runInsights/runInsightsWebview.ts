import type { Disposable, Uri, WebviewPanel } from 'vscode';
import { Uri as VscodeUri, env, window, workspace } from 'vscode';
import { INSIGHTS_CONFIG, INSIGHTS_WEBVIEW } from '../../insights/constants';
import { buildInsightsReport } from '../../insights/insightsService';
import { InsightsCancelledError } from '../../insights/parser/jsonlParser';
import { readInsightsSettings } from '../../insights/settings/vscodeInsightsSettings';
import { SESSION_MESSAGES } from '../../sessions/constants';
import { launchSessionTerminal, resolveWorkingDirectory } from '../../sessions/sessionTerminal';
import { createNonce } from '../../system/nonce';
import type { RunInsight } from '../../insights/models/insight';
import type { ExtensionToWebviewMessage, WebviewToExtensionMessage } from './protocol';
import { RUN_INSIGHTS_MESSAGE } from './protocol';
import { runInsightsWebviewDescriptor } from './registration';
import { resumeCommandFor, runViewId, toViewModel } from './viewModelMapper';
import type { InsightsPlatform } from '../../insights/platform';
import { PLATFORM_NAMES } from '../../insights/platform';

export class RunInsightsWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private projectRoot: string | undefined;
  private platform: InsightsPlatform = 'codex';
  private refreshTimer: NodeJS.Timeout | undefined;
  private panelDisposables: Disposable[] = [];
  private refreshSequence = 0;
  private scanController: AbortController | undefined;
  private runs: readonly RunInsight[] = [];

  constructor(private readonly extensionUri: Uri) {}

  async show(projectRoot: string, platform: InsightsPlatform): Promise<void> {
    this.projectRoot = projectRoot;
    this.platform = platform;
    if (this.panel != null) {
      this.panel.title = this.panelTitle();
      this.panel.reveal(runInsightsWebviewDescriptor.column);
      await this.refresh();
      return;
    }

    this.panel = window.createWebviewPanel(
      runInsightsWebviewDescriptor.id,
      runInsightsWebviewDescriptor.title,
      runInsightsWebviewDescriptor.column,
      {
        enableScripts: true,
        retainContextWhenHidden: runInsightsWebviewDescriptor.retainContextWhenHidden,
        enableFindWidget: runInsightsWebviewDescriptor.enableFindWidget,
        localResourceRoots: [
          VscodeUri.joinPath(this.extensionUri, ...INSIGHTS_WEBVIEW.distributionDirectory),
          VscodeUri.joinPath(this.extensionUri, 'media'),
        ],
      },
    );
    this.panel.iconPath = {
      light: VscodeUri.joinPath(this.extensionUri, ...runInsightsWebviewDescriptor.iconPath.light),
      dark: VscodeUri.joinPath(this.extensionUri, ...runInsightsWebviewDescriptor.iconPath.dark),
    };
    this.panel.title = this.panelTitle();
    await this.initialize(this.panel);
  }

  dispose(): void {
    this.disposePanel();
    this.panel?.dispose();
    this.panel = undefined;
  }

  private async initialize(panel: WebviewPanel): Promise<void> {
    panel.webview.html = await this.getHtml(panel);
    this.panelDisposables = [
      panel.webview.onDidReceiveMessage((message: WebviewToExtensionMessage) =>
        this.handle(message),
      ),
      panel.onDidDispose(() => {
        this.disposePanel();
        this.panel = undefined;
      }),
    ];
    this.configureAutoRefresh();
  }

  private handle(message: WebviewToExtensionMessage): void {
    switch (message.type) {
      case RUN_INSIGHTS_MESSAGE.ready:
      case RUN_INSIGHTS_MESSAGE.refresh:
        void this.refresh();
        break;
      case RUN_INSIGHTS_MESSAGE.resume:
        void this.resume(message.runId);
        break;
      case RUN_INSIGHTS_MESSAGE.copySessionId:
        void env.clipboard
          .writeText(message.sessionId)
          .then(() => window.showInformationMessage(`Copied session ID ${message.sessionId}.`));
        break;
    }
  }

  /** Resumes the selected run in a terminal opened at its recorded directory. */
  private async resume(runId: string): Promise<void> {
    const projectRoot = this.projectRoot;
    const run = this.runs.find((insight) => runViewId(insight) === runId);
    const command = resumeCommandFor(this.platform, run?.sessionId);
    if (projectRoot == null || run?.sessionId == null || command == null) return;

    const cwd = await resolveWorkingDirectory(
      { sessionId: run.sessionId, workingDirectory: run.workingDirectory },
      projectRoot,
    );
    try {
      launchSessionTerminal(
        `${PLATFORM_NAMES[this.platform]}: ${run.sessionId.slice(0, 8)}`,
        cwd,
        command,
      );
    } catch (error) {
      void window.showErrorMessage(
        SESSION_MESSAGES.launchFailed(
          PLATFORM_NAMES[this.platform],
          error instanceof Error ? error.message : 'unknown error',
        ),
      );
    }
  }

  private async getHtml(panel: WebviewPanel): Promise<string> {
    const webviewRoot = VscodeUri.joinPath(
      this.extensionUri,
      ...INSIGHTS_WEBVIEW.distributionDirectory,
    );
    const template = new TextDecoder().decode(
      await workspace.fs.readFile(VscodeUri.joinPath(webviewRoot, INSIGHTS_WEBVIEW.templateFile)),
    );
    const stylesheetUri = panel.webview.asWebviewUri(
      VscodeUri.joinPath(webviewRoot, INSIGHTS_WEBVIEW.stylesheetFile),
    );
    const scriptUri = panel.webview.asWebviewUri(
      VscodeUri.joinPath(webviewRoot, INSIGHTS_WEBVIEW.scriptFile),
    );
    const iconUri = panel.webview.asWebviewUri(
      VscodeUri.joinPath(this.extensionUri, ...runInsightsWebviewDescriptor.iconPath.light),
    );
    const darkIconUri = panel.webview.asWebviewUri(
      VscodeUri.joinPath(this.extensionUri, ...runInsightsWebviewDescriptor.iconPath.dark),
    );

    return template
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.cspSource, panel.webview.cspSource)
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.nonce, createNonce())
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.stylesheetUri, stylesheetUri.toString())
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.scriptUri, scriptUri.toString())
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.iconUri, iconUri.toString())
      .replaceAll(INSIGHTS_WEBVIEW.placeholders.darkIconUri, darkIconUri.toString());
  }

  private configureAutoRefresh(): void {
    const settings = readInsightsSettings();
    if (!settings.autoRefreshEnabled) return;

    this.refreshTimer = setInterval(
      () => void this.refresh(),
      Math.max(INSIGHTS_CONFIG.minimumRefreshIntervalSeconds, settings.refreshIntervalSeconds) *
        1000,
    );
  }

  private async refresh(): Promise<void> {
    const panel = this.panel;
    const projectRoot = this.projectRoot;
    if (panel == null || projectRoot == null) return;
    const sequence = ++this.refreshSequence;
    // A newer refresh, or closing the panel, cancels the scan in progress.
    this.scanController?.abort();
    const controller = new AbortController();
    this.scanController = controller;

    await this.post(panel, {
      type: RUN_INSIGHTS_MESSAGE.loading,
      requestId: sequence,
      platformName: PLATFORM_NAMES[this.platform],
    });
    if (!this.isCurrentRefresh(panel, projectRoot, sequence)) return;
    try {
      const settings = readInsightsSettings();
      const report = await buildInsightsReport(
        projectRoot,
        settings,
        this.platform,
        controller.signal,
      );
      if (!this.isCurrentRefresh(panel, projectRoot, sequence)) return;
      this.runs = report.insights;
      await this.post(panel, {
        type: RUN_INSIGHTS_MESSAGE.report,
        requestId: sequence,
        value: toViewModel(report, settings.enableSuggestions),
      });
    } catch (ex) {
      if (ex instanceof InsightsCancelledError) return;
      if (!this.isCurrentRefresh(panel, projectRoot, sequence)) return;
      await this.post(panel, {
        type: RUN_INSIGHTS_MESSAGE.error,
        requestId: sequence,
        platformName: PLATFORM_NAMES[this.platform],
        message: `Could not show SkillOps run insights: ${
          ex instanceof Error ? ex.message : String(ex)
        }`,
      });
    }
  }

  private async post(panel: WebviewPanel, message: ExtensionToWebviewMessage): Promise<void> {
    await panel.webview.postMessage(message);
  }

  private isCurrentRefresh(panel: WebviewPanel, projectRoot: string, sequence: number): boolean {
    return (
      this.panel === panel && this.projectRoot === projectRoot && this.refreshSequence === sequence
    );
  }

  private panelTitle(): string {
    return `SkillOps: ${PLATFORM_NAMES[this.platform]} Run Insights`;
  }

  private disposePanel(): void {
    this.refreshSequence += 1;
    this.scanController?.abort();
    this.scanController = undefined;
    if (this.refreshTimer != null) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = undefined;
    }
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
