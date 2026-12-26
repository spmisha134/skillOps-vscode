import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, env, window } from 'vscode';
import { PLATFORM_NAMES } from '../../insights/platform';
import { normalizeSettings } from '../../insights/settings/insightsSettings';
import { readInsightsSettings } from '../../insights/settings/vscodeInsightsSettings';
import {
  findClaudeForkableSessions,
  findClaudeProjectSessions,
} from '../../sessions/claudeSessionService';
import {
  findCodexForkableSessions,
  findCodexProjectSessions,
} from '../../sessions/codexSessionService';
import { SESSION_MESSAGES } from '../../sessions/constants';
import type { ClaudeSession, CodexSession } from '../../sessions/models';
import { launchSessionTerminal, resolveWorkingDirectory } from '../../sessions/sessionTerminal';
import { CLAUDE_MODEL_ALIASES, loadCodexModelCatalog } from '../../sessions/sessionModels';
import { renderWebviewHtml } from '../webviewHtml';
import type {
  QuickActionId,
  ResumeSessionExtensionMessage,
  ResumeSessionPlatform,
  ResumeSessionViewModel,
  ResumeSessionWebviewMessage,
  SessionChoices,
  SessionOperation,
} from './protocol';
import { RESUME_SESSION_MESSAGE } from './protocol';
import {
  DEFAULT_CHOICES,
  quickActionCommand,
  sanitizeChoices,
  sessionCommandFor,
  toResumeSessionViewModel,
} from './viewModelMapper';

const ASSETS = {
  template: 'resume-session.html',
  stylesheet: 'resume-session.css',
  script: 'resume-session.js',
} as const;

interface ScanResult {
  readonly sessions: readonly (CodexSession | ClaudeSession)[];
  readonly warnings: readonly string[];
  readonly baseModels: readonly string[];
}

/**
 * Dedicated Resume or Fork Session screen, one panel per platform and operation, so
 * sessions are browsed on a real screen instead of the Quick Pick search UI.
 */
export class ResumeSessionWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private target: WorkspaceFolder | undefined;
  private scan: ScanResult | undefined;
  private choices: SessionChoices = DEFAULT_CHOICES;
  private viewModel: ResumeSessionViewModel | undefined;
  private requestSequence = 0;

  constructor(
    private readonly extensionUri: Uri,
    private readonly platform: ResumeSessionPlatform,
    private readonly operation: SessionOperation = 'resume',
  ) {}

  async show(target: WorkspaceFolder): Promise<void> {
    this.target = target;
    if (this.panel != null) {
      this.panel.reveal(ViewColumn.Active);
      await this.refresh();
      return;
    }

    const panel = window.createWebviewPanel(
      `skillops.${this.operation}Session.${this.platform}`,
      this.panelTitle(),
      ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        enableFindWidget: true,
        localResourceRoots: [VscodeUri.joinPath(this.extensionUri, 'dist', 'webview')],
      },
    );
    this.panel = panel;
    panel.iconPath = {
      light: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops.png'),
      dark: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops-dark.png'),
    };
    panel.webview.html = await renderWebviewHtml(panel, this.extensionUri, ASSETS);
    this.panelDisposables = [
      panel.webview.onDidReceiveMessage((message: ResumeSessionWebviewMessage) =>
        this.handle(message),
      ),
      panel.onDidDispose(() => {
        this.disposePanel();
        this.panel = undefined;
      }),
    ];
  }

  dispose(): void {
    this.disposePanel();
    this.panel?.dispose();
    this.panel = undefined;
  }

  private handle(message: ResumeSessionWebviewMessage): void {
    switch (message.type) {
      case RESUME_SESSION_MESSAGE.ready:
      case RESUME_SESSION_MESSAGE.refresh:
        void this.refresh();
        break;
      case RESUME_SESSION_MESSAGE.choices:
        this.choices = sanitizeChoices(this.platform, message.choices);
        void this.republish();
        break;
      case RESUME_SESSION_MESSAGE.launch:
        void this.launchSession(message.sessionId);
        break;
      case RESUME_SESSION_MESSAGE.quickAction:
        void this.runQuickAction(message.action, message.name);
        break;
      case RESUME_SESSION_MESSAGE.copySessionId:
        void env.clipboard
          .writeText(message.sessionId)
          .then(() => window.showInformationMessage(`Copied session ID ${message.sessionId}.`));
        break;
    }
  }

  private async refresh(): Promise<void> {
    const target = this.target;
    if (this.panel == null || target == null) return;
    const requestId = ++this.requestSequence;

    await this.post({
      type: RESUME_SESSION_MESSAGE.loading,
      requestId,
      platformName: PLATFORM_NAMES[this.platform],
      operation: this.operation,
    });
    try {
      const scan = await this.scanSessions(target.uri.fsPath);
      if (requestId !== this.requestSequence) return;
      this.scan = scan;
      await this.publish(requestId);
    } catch (error) {
      if (requestId !== this.requestSequence) return;
      await this.post({
        type: RESUME_SESSION_MESSAGE.error,
        requestId,
        message: `Could not read ${PLATFORM_NAMES[this.platform]} sessions: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  }

  private async scanSessions(projectRoot: string): Promise<ScanResult> {
    const settings = normalizeSettings(readInsightsSettings());
    if (this.platform === 'codex') {
      const [result, catalog] = await Promise.all([
        this.operation === 'fork'
          ? findCodexForkableSessions(projectRoot, settings)
          : findCodexProjectSessions(projectRoot, settings),
        loadCodexModelCatalog(settings.codexHomePath),
      ]);
      return { ...result, baseModels: catalog.modelNames };
    }
    const result =
      this.operation === 'fork'
        ? await findClaudeForkableSessions(projectRoot, settings)
        : await findClaudeProjectSessions(projectRoot, settings);
    return { ...result, baseModels: CLAUDE_MODEL_ALIASES };
  }

  /** Rebuilds every command for new choices without scanning sessions again. */
  private async republish(): Promise<void> {
    if (this.scan == null) return;
    await this.publish(this.requestSequence);
  }

  private async publish(requestId: number): Promise<void> {
    const target = this.target;
    const scan = this.scan;
    if (target == null || scan == null) return;
    this.viewModel = toResumeSessionViewModel({
      platform: this.platform,
      operation: this.operation,
      workspaceName: target.name,
      projectRoot: target.uri.fsPath,
      sessions: scan.sessions,
      warnings: scan.warnings,
      baseModels: scan.baseModels,
      choices: this.choices,
    });
    await this.post({ type: RESUME_SESSION_MESSAGE.sessions, requestId, value: this.viewModel });
  }

  private async launchSession(sessionId: string): Promise<void> {
    const session = this.viewModel?.sessions.find((item) => item.sessionId === sessionId);
    const projectRoot = this.target?.uri.fsPath;
    if (session == null || projectRoot == null) return;
    await this.launch(() => {
      const command = sessionCommandFor(
        this.platform,
        this.operation,
        sessionId,
        projectRoot,
        this.choices,
      );
      // A fork opens in this workspace; a resumed session where it was recorded.
      const workingDirectory = this.operation === 'fork' ? undefined : session.workingDirectory;
      return { command, label: session.shortId, workingDirectory };
    });
  }

  private async runQuickAction(action: QuickActionId, name?: string): Promise<void> {
    if (this.platform !== 'claude' || this.operation !== 'resume') return;
    await this.launch(() => {
      const command = quickActionCommand(action, this.choices, name);
      return command === undefined ? undefined : { command, label: 'session' };
    });
  }

  private async launch(
    build: () => { command: string; label: string; workingDirectory?: string } | undefined,
  ): Promise<void> {
    const projectRoot = this.target?.uri.fsPath;
    if (projectRoot == null) return;
    try {
      const launch = build();
      if (launch == null) return;
      const cwd = await resolveWorkingDirectory(
        launch.workingDirectory == null
          ? undefined
          : { sessionId: launch.label, workingDirectory: launch.workingDirectory },
        projectRoot,
      );
      launchSessionTerminal(
        `${PLATFORM_NAMES[this.platform]}: ${launch.label}`,
        cwd,
        launch.command,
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

  private panelTitle(): string {
    const verb = this.operation === 'fork' ? 'Fork' : 'Resume';
    return `SkillOps: ${verb} ${PLATFORM_NAMES[this.platform]} Session`;
  }

  private async post(message: ResumeSessionExtensionMessage): Promise<void> {
    await this.panel?.webview.postMessage(message);
  }

  private disposePanel(): void {
    this.requestSequence += 1;
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
