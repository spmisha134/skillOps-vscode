import type { Disposable, QuickPickItem, Uri } from 'vscode';
import { commands, window } from 'vscode';
import type { Command } from '../constants.commands';
import { PLATFORM_NAMES } from '../insights/platform';
import { normalizeSettings } from '../insights/settings/insightsSettings';
import { readInsightsSettings } from '../insights/settings/vscodeInsightsSettings';
import { SESSION_MESSAGES } from '../sessions/constants';
import {
  NO_MODEL_OVERRIDE,
  newSessionCommand,
  newSessionPermissionOptions,
} from '../sessions/newSessionPlan';
import { CLAUDE_MODEL_ALIASES, loadCodexModelCatalog } from '../sessions/sessionModels';
import { launchSessionTerminal, resolveWorkingDirectory } from '../sessions/sessionTerminal';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { ResumeSessionPlatform } from '../webviews/resumeSession/protocol';

interface ModelItem extends QuickPickItem {
  readonly modelName?: string;
}

interface AccessItem extends QuickPickItem {
  readonly mode: string;
}

/**
 * Starts a new Codex or Claude session in the workspace. It never scans existing
 * sessions: the only file read is Codex's small local model cache.
 */
export class NewSessionCommand {
  constructor(
    private readonly command: Command,
    private readonly platform: ResumeSessionPlatform,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace == null) return;
    const platformName = PLATFORM_NAMES[this.platform];

    const modelName = await this.pickModel(platformName);
    if (modelName === null) return;
    const mode = await this.pickAccess(platformName, modelName);
    if (mode === undefined) return;

    try {
      const command = newSessionCommand(this.platform, modelName, mode);
      const cwd = await resolveWorkingDirectory(undefined, workspace.uri.fsPath);
      launchSessionTerminal(`${platformName}: new session`, cwd, command);
    } catch (error) {
      void window.showErrorMessage(
        SESSION_MESSAGES.launchFailed(
          platformName,
          error instanceof Error ? error.message : 'unknown error',
        ),
      );
    }
  }

  /** Returns the model to pass, undefined for no override, or null when cancelled. */
  private async pickModel(platformName: string): Promise<string | undefined | null> {
    const picker = window.createQuickPick<ModelItem>();
    picker.title = `New ${platformName} Session: Model`;
    picker.placeholder = 'Choose a model, or type any model name';
    picker.busy = this.platform === 'codex';
    const base: ModelItem[] = [
      { label: NO_MODEL_OVERRIDE, description: 'Use your configured model' },
    ];
    picker.items = base;

    const suggestions =
      this.platform === 'codex'
        ? loadCodexModelCatalog(normalizeSettings(readInsightsSettings()).codexHomePath).then(
            (catalog) => ({
              names: catalog.modelNames,
              source: catalog.fromLocalCache ? 'From Codex model cache' : 'Built-in suggestion',
            }),
          )
        : Promise.resolve({ names: CLAUDE_MODEL_ALIASES, source: 'Claude model alias' });

    const known = (): ModelItem[] => picker.items.filter((item) => !item.alwaysShow);
    void suggestions.then(({ names, source }) => {
      picker.busy = false;
      picker.items = [
        ...base,
        ...names.map((name) => ({ label: name, description: source, modelName: name })),
      ];
    });
    picker.onDidChangeValue((value) => {
      const typed = value.trim();
      const listed = known();
      const exists = listed.some((item) => item.modelName === typed);
      picker.items =
        typed && !exists
          ? [
              ...listed,
              { label: typed, description: 'Typed model name', modelName: typed, alwaysShow: true },
            ]
          : listed;
    });

    return new Promise((resolve) => {
      let accepted = false;
      picker.onDidAccept(() => {
        accepted = true;
        resolve(picker.selectedItems[0]?.modelName);
        picker.hide();
      });
      picker.onDidHide(() => {
        if (!accepted) resolve(null);
        picker.dispose();
      });
      picker.show();
    });
  }

  private async pickAccess(
    platformName: string,
    modelName: string | undefined,
  ): Promise<string | undefined> {
    const items: AccessItem[] = newSessionPermissionOptions(this.platform).map((option) => ({
      label: option.label,
      description: newSessionCommand(this.platform, modelName, option.mode),
      detail: option.description,
      mode: option.mode,
    }));
    const selected = await window.showQuickPick(items, {
      title: `New ${platformName} Session: Access`,
      placeHolder: 'Choose what the session may do; the command shown is what will run',
      matchOnDetail: true,
    });
    return selected?.mode;
  }
}
