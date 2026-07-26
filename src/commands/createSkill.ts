import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import type { Command } from '../constants.commands';
import type { SkillPlatform } from '../skills/models/skill';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { SkillCreationWebviewProvider } from '../webviews/skillCreation/skillCreationWebview';

export class CreateSkillCommand {
  constructor(
    private readonly command: Command,
    private readonly platform: SkillPlatform,
    private readonly webview: SkillCreationWebviewProvider,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace == null) return;

    await this.webview.show(this.platform, workspace);
  }
}
