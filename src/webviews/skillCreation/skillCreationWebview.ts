import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, window } from 'vscode';
import { SKILL_PATHS } from '../../skills/generation/constants';
import { normalizeSkillName } from '../../skills/generation/skillGenerator';
import { SKILL_PLATFORMS, type SkillPlatform } from '../../skills/models/skill';
import { CREATION_MESSAGES } from '../../skills/messages';
import { writeSkill } from '../../skills/skillWriter';
import { renderWebviewHtml, WEBVIEW_ROOT } from '../webviewHtml';
import type { SkillCreationExtensionMessage, SkillCreationWebviewMessage } from './protocol';
import { SKILL_CREATION_MESSAGE } from './protocol';
import type { SkillValidationReporter } from '../../commands/validateSkills';

const ASSETS = {
  template: 'skill-creation.html',
  stylesheet: 'skill-creation.css',
  script: 'skill-creation.js',
} as const;

export class SkillCreationWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private platform: SkillPlatform = 'codex';
  private target: WorkspaceFolder | undefined;

  constructor(
    private readonly extensionUri: Uri,
    private readonly validator?: SkillValidationReporter,
  ) {}

  async show(platform: SkillPlatform, target: WorkspaceFolder): Promise<void> {
    this.platform = platform;
    this.target = target;
    if (this.panel != null) {
      this.panel.title = `Create ${SKILL_PLATFORMS[platform].displayName} Skill`;
      this.panel.reveal(ViewColumn.Active);
      await this.initializeForm();
      return;
    }

    const panel = window.createWebviewPanel(
      'skillops.skillCreation',
      `Create ${SKILL_PLATFORMS[platform].displayName} Skill`,
      ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [VscodeUri.joinPath(this.extensionUri, ...WEBVIEW_ROOT)],
      },
    );
    this.panel = panel;
    panel.iconPath = {
      light: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops.png'),
      dark: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops-dark.png'),
    };
    panel.webview.html = await renderWebviewHtml(panel, this.extensionUri, ASSETS);
    this.panelDisposables = [
      panel.webview.onDidReceiveMessage((message: SkillCreationWebviewMessage) => {
        if (message.type === SKILL_CREATION_MESSAGE.ready) void this.initializeForm();
        if (message.type === SKILL_CREATION_MESSAGE.submit) void this.create(message.value);
      }),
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

  private async initializeForm(): Promise<void> {
    const target = this.target;
    if (target == null) return;
    await this.post({
      type: SKILL_CREATION_MESSAGE.initialize,
      platform: this.platform,
      platformName: SKILL_PLATFORMS[this.platform].displayName,
      workspaceName: target.name,
    });
  }

  private async create(value: {
    readonly name: string;
    readonly description: string;
    readonly createScriptsDirectory: boolean;
    readonly createAssetsDirectory: boolean;
  }): Promise<void> {
    const target = this.target;
    if (target == null) return;
    await this.post({ type: SKILL_CREATION_MESSAGE.submitting });
    try {
      const skillName = normalizeSkillName(value.name);
      if (!value.description.trim()) throw new Error('Description is required.');
      const skillUri = await writeSkill(target, this.platform, value);
      const platformName = SKILL_PLATFORMS[this.platform].displayName;
      const successMessage = `${platformName} skill "${skillName}" created successfully.`;
      await this.post({
        type: SKILL_CREATION_MESSAGE.created,
        message: successMessage,
      });
      // Every platform is validated right after Create, as in the IntelliJ plugin.
      const summary = await this.validator?.check(
        target.uri.fsPath,
        this.platform,
        [skillUri.fsPath],
        true,
      );
      const show =
        summary?.severity === 'error'
          ? window.showErrorMessage
          : summary?.severity === 'warning'
            ? window.showWarningMessage
            : window.showInformationMessage;
      const action =
        summary?.detail === undefined
          ? await show(successMessage, CREATION_MESSAGES.openSkillFile)
          : await show(
              summary.message,
              { modal: true, detail: summary.detail },
              CREATION_MESSAGES.openSkillFile,
            );
      if (action != null) {
        await window.showTextDocument(VscodeUri.joinPath(skillUri, SKILL_PATHS.skillFile));
      }
    } catch (error) {
      await this.post({
        type: SKILL_CREATION_MESSAGE.error,
        message: `Could not create skill: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  private async post(message: SkillCreationExtensionMessage): Promise<void> {
    await this.panel?.webview.postMessage(message);
  }

  private disposePanel(): void {
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
