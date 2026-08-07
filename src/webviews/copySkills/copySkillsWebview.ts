import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, window } from 'vscode';
import { SKILL_PATHS } from '../../skills/generation/constants';
import type { SkillConflictPolicy, SkillCopyResult } from '../../skills/copy/models';
import { discoverPlatformSkills } from '../../skills/copy/skillDiscovery';
import { copySkills } from '../../skills/copy/skillCopyService';
import { describeCopyItem, summarizeCopyResult } from '../../skills/copy/skillCopySummary';
import { SKILL_PLATFORMS, type SkillPlatform } from '../../skills/models/skill';
import { renderWebviewHtml } from '../webviewHtml';
import type {
  ConflictAnswer,
  CopyRequestViewModel,
  CopySkillsExtensionMessage,
  CopySkillsWebviewMessage,
  PlatformViewModel,
} from './protocol';
import { COPY_SKILLS_MESSAGE } from './protocol';

const ASSETS = {
  template: 'copy-skills.html',
  stylesheet: 'copy-skills.css',
  script: 'copy-skills.js',
} as const;

const PANEL_TITLE = 'SkillOps: Copy Skills';

const DETAILS_ACTION = 'Show Details';

const platformViewModels = (): readonly PlatformViewModel[] =>
  (Object.keys(SKILL_PLATFORMS) as readonly SkillPlatform[]).map((platform) => ({
    id: platform,
    displayName: SKILL_PLATFORMS[platform].displayName,
    skillsDirectory: `${SKILL_PLATFORMS[platform].projectDirectory}/${SKILL_PATHS.skillsDirectory}`,
  }));

const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : String(error);

/**
 * Dedicated Copy Skills screen. The panel owns the whole flow — source, skill
 * selection, target, conflict handling, and results — so nothing falls back to
 * the Quick Pick search UI.
 */
export class CopySkillsWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private target: WorkspaceFolder | undefined;
  private pendingConflict: ((answer: ConflictAnswer) => void) | undefined;
  private readonly output = window.createOutputChannel('SkillOps Copy Skills');

  constructor(private readonly extensionUri: Uri) {}

  async show(target: WorkspaceFolder): Promise<void> {
    this.target = target;
    if (this.panel != null) {
      this.panel.reveal(ViewColumn.Active);
      await this.initializeForm();
      return;
    }

    const panel = window.createWebviewPanel('skillops.copySkills', PANEL_TITLE, ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [VscodeUri.joinPath(this.extensionUri, 'dist', 'webview')],
    });
    this.panel = panel;
    panel.iconPath = {
      light: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops.png'),
      dark: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops-dark.png'),
    };
    panel.webview.html = await renderWebviewHtml(panel, this.extensionUri, ASSETS);
    this.panelDisposables = [
      panel.webview.onDidReceiveMessage((message: CopySkillsWebviewMessage) =>
        this.handle(message),
      ),
      panel.onDidDispose(() => {
        this.resolvePendingConflict({ policy: 'cancel' });
        this.disposePanel();
        this.panel = undefined;
      }),
    ];
  }

  dispose(): void {
    this.disposePanel();
    this.panel?.dispose();
    this.panel = undefined;
    this.output.dispose();
  }

  private handle(message: CopySkillsWebviewMessage): void {
    switch (message.type) {
      case COPY_SKILLS_MESSAGE.ready:
        void this.initializeForm();
        break;
      case COPY_SKILLS_MESSAGE.loadSkills:
        void this.loadSkills(message.platform);
        break;
      case COPY_SKILLS_MESSAGE.submit:
        void this.copy(message.value);
        break;
      case COPY_SKILLS_MESSAGE.resolveConflict:
        this.resolvePendingConflict(message.value);
        break;
    }
  }

  private async initializeForm(): Promise<void> {
    const target = this.target;
    if (target == null) return;
    await this.post({
      type: COPY_SKILLS_MESSAGE.initialize,
      workspaceName: target.name,
      platforms: platformViewModels(),
    });
  }

  private async loadSkills(platform: SkillPlatform): Promise<void> {
    const target = this.target;
    if (target == null) return;
    try {
      const discovered = await discoverPlatformSkills(target.uri.fsPath, platform);
      await this.post({
        type: COPY_SKILLS_MESSAGE.skills,
        platform,
        skills: discovered.map(({ folderName, displayName, isValid, issue }) => ({
          folderName,
          displayName,
          isValid,
          issue,
        })),
        emptyMessage: discovered.length
          ? undefined
          : `No ${SKILL_PLATFORMS[platform].displayName} skills were found under ${SKILL_PLATFORMS[platform].projectDirectory}/${SKILL_PATHS.skillsDirectory}.`,
      });
    } catch (error) {
      await this.post({
        type: COPY_SKILLS_MESSAGE.error,
        message: `Could not read ${SKILL_PLATFORMS[platform].displayName} skills: ${errorMessage(error)}`,
      });
    }
  }

  private async copy(request: CopyRequestViewModel): Promise<void> {
    const target = this.target;
    if (target == null) return;
    if (!request.skillNames.length) {
      await this.post({
        type: COPY_SKILLS_MESSAGE.error,
        message: 'Select at least one skill to copy.',
      });
      return;
    }

    await this.post({
      type: COPY_SKILLS_MESSAGE.busy,
      message: `Copying ${request.skillNames.length} skill(s) to ${SKILL_PLATFORMS[request.targetPlatform].displayName}…`,
    });
    try {
      const result = await copySkills(
        {
          projectRoot: target.uri.fsPath,
          sourcePlatform: request.sourcePlatform,
          targetPlatform: request.targetPlatform,
          sourceSkillNames: request.skillNames,
          conflictPolicy: request.conflictPolicy,
        },
        this.conflictResolver(request.conflictPolicy),
      );
      await this.report(result, request.targetPlatform);
    } catch (error) {
      await this.post({
        type: COPY_SKILLS_MESSAGE.error,
        message: `Could not copy skills: ${errorMessage(error)}`,
      });
    }
  }

  /**
   * Resolves `ask` conflicts in the panel itself, one prompt per conflicting
   * skill. `cancel` stops prompting and skips every remaining conflict.
   */
  private conflictResolver(requested: SkillConflictPolicy) {
    let cancelled = false;
    return async (sourceName: string, targetPath: string): Promise<SkillConflictPolicy> => {
      if (requested !== 'ask') return requested;
      if (cancelled) return 'skip';

      const answer = await this.askConflict(sourceName, targetPath);
      if (answer.policy === 'cancel') {
        cancelled = true;
        return 'skip';
      }
      return answer.policy;
    };
  }

  private async askConflict(sourceName: string, targetPath: string): Promise<ConflictAnswer> {
    if (this.panel == null) return { policy: 'cancel' };
    this.resolvePendingConflict({ policy: 'cancel' });
    const answer = new Promise<ConflictAnswer>((resolve) => {
      this.pendingConflict = resolve;
    });
    await this.post({ type: COPY_SKILLS_MESSAGE.conflict, sourceName, targetPath });
    return answer;
  }

  private resolvePendingConflict(answer: ConflictAnswer): void {
    const pending = this.pendingConflict;
    this.pendingConflict = undefined;
    pending?.(answer);
  }

  /**
   * Reports the outcome as a transient notification rather than panel content,
   * so a finished copy never leaves a banner the user has to scroll back up to
   * and dismiss. Per-skill detail stays in the output channel.
   */
  private async report(result: SkillCopyResult, targetPlatform: SkillPlatform): Promise<void> {
    const summary = summarizeCopyResult(result, targetPlatform);
    this.output.appendLine(summary);
    result.items.forEach((item) => this.output.appendLine(`  ${describeCopyItem(item)}`));
    await this.post({ type: COPY_SKILLS_MESSAGE.result });

    const failed = result.items.some((item) => item.status === 'failed');
    const notify = failed ? window.showWarningMessage : window.showInformationMessage;
    const choice = await notify(summary, DETAILS_ACTION);
    if (choice === DETAILS_ACTION) this.output.show(true);
  }

  private async post(message: CopySkillsExtensionMessage): Promise<void> {
    await this.panel?.webview.postMessage(message);
  }

  private disposePanel(): void {
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
