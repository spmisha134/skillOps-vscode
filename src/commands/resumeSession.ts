import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import type { Command } from '../constants.commands';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { ResumeSessionWebviewProvider } from '../webviews/resumeSession/resumeSessionWebview';

export type { ResumeSessionPlatform } from '../webviews/resumeSession/protocol';

export class ResumeSessionCommand {
  constructor(
    private readonly command: Command,
    private readonly webview: ResumeSessionWebviewProvider,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace != null) await this.webview.show(workspace);
  }
}
