import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import type { Command } from '../constants.commands';
import type { InsightsPlatform } from '../insights/platform';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { RunInsightsWebviewProvider } from '../webviews/runInsights/runInsightsWebview';

export class ShowRunInsightsCommand {
  constructor(
    private readonly command: Command,
    private readonly platform: InsightsPlatform,
    private readonly webview: RunInsightsWebviewProvider,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace != null) {
      await this.webview.show(workspace.uri.fsPath, this.platform);
    }
  }
}
