import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import type { Command } from '../constants.commands';
import type { MemoryProvider } from '../memory/models';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { MemoryExplorerWebviewProvider } from '../webviews/memoryExplorer/memoryExplorerWebview';

/** Opens the read-only Memory Explorer filtered to one agent. */
export class ShowMemoryCommand {
  constructor(
    private readonly command: Command,
    private readonly provider: MemoryProvider,
    private readonly webview: MemoryExplorerWebviewProvider,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace != null) await this.webview.show(this.provider, workspace);
  }
}
