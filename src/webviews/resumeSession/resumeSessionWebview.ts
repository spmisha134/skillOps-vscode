import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, env, window } from 'vscode';
import { PLATFORM_NAMES } from '../../insights/platform';
import { normalizeSettings } from '../../insights/settings/insightsSettings';
import { readInsightsSettings } from '../../insights/settings/vscodeInsightsSettings';
import { findClaudeProjectSessions } from '../../sessions/claudeSessionService';
import { findCodexProjectSessions } from '../../sessions/codexSessionService';
import { SESSION_MESSAGES } from '../../sessions/constants';
import { claudeNamedSessionCommand } from '../../sessions/resumeCommands';
import { launchSessionTerminal, resolveWorkingDirectory } from '../../sessions/sessionTerminal';
import { renderWebviewHtml } from '../webviewHtml';
import type {
  QuickActionId,
  ResumeSessionExtensionMessage,
  ResumeSessionPlatform,
  ResumeSessionViewModel,
  ResumeSessionWebviewMessage,
} from './protocol';
import { RESUME_SESSION_MESSAGE } from './protocol';
import { quickActionsFor, resumeCommandFor, toResumeSessionViewModel } from './viewModelMapper';

const ASSETS = {
  template: 'resume-session.html',
  stylesheet: 'resume-session.css',
  script: 'resume-session.js',
} as const;

/**
 * Dedicated Resume Session screen, one panel per platform, so sessions are
 * browsed on a real screen instead of the Quick Pick search UI.
 */
export class ResumeSessionWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private target: WorkspaceFolder | undefined;
  private viewModel: ResumeSessionViewModel | undefined;
  private requestSequence = 0;

  constructor(
    private readonly extensionUri: Uri,
    private readonly platform: ResumeSessionPlatform,
  ) {}

  async show(target: WorkspaceFolder): Promise<void> {
    this.target = target;
    if (this.panel != null) {
      this.panel.reveal(ViewColumn.Active);
      await this.refresh();
      return;
    }

    const panel = window.createWebviewPanel(
      `skillops.resumeSession.${this.platform}`,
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
      case RESUME_SESSION_MESSAGE.resume:
        void this.resume(message.sessionId);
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
    });
    try {
      const projectRoot = target.uri.fsPath;
      const settings = normalizeSettings(readInsightsSettings());
      const result =
        this.platform === 'codex'
          ? await findCodexProjectSessions(projectRoot, settings)
          : await findClaudeProjectSessions(projectRoot, settings);
      if (requestId !== this.requestSequence) return;
      this.viewModel = toResumeSessionViewModel(
        this.platform,
        target.name,
        projectRoot,
        result.sessions,
        result.warnings,
      );
      await this.post({
        type: RESUME_SESSION_MESSAGE.sessions,
        requestId,
        value: this.viewModel,
      });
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

  private async resume(sessionId: string): Promise<void> {
    const session = this.viewModel?.sessions.find((item) => item.sessionId === sessionId);
    if (session == null) return;
    await this.launch(
      resumeCommandFor(this.platform, sessionId),
      session.shortId,
      session.workingDirectory,
    );
  }

  private async runQuickAction(action: QuickActionId, name?: string): Promise<void> {
    const quickAction = quickActionsFor(this.platform).find((item) => item.id === action);
    if (quickAction == null) return;
    if (quickAction.requiresName && !name?.trim()) return;
    const command = quickAction.requiresName
      ? claudeNamedSessionCommand(name as string)
      : quickAction.command;
    await this.launch(command, 'session', undefined);
  }

  private async launch(
    command: string,
    shortId: string,
    workingDirectory: string | undefined,
  ): Promise<void> {
    const projectRoot = this.target?.uri.fsPath;
    if (projectRoot == null) return;
    const cwd = await resolveWorkingDirectory(
      workingDirectory == null ? undefined : { sessionId: shortId, workingDirectory },
      projectRoot,
    );
    try {
      launchSessionTerminal(`${PLATFORM_NAMES[this.platform]}: ${shortId}`, cwd, command);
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
    return `SkillOps: Resume ${PLATFORM_NAMES[this.platform]} Session`;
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
