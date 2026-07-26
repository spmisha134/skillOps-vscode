import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import { Commands } from '../constants.commands';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { RunInsightsWebviewProvider } from '../webviews/runInsights/runInsightsWebview';

export class ShowRunInsightsCommand {
  constructor(private readonly webview: RunInsightsWebviewProvider) {}

  register(): Disposable {
    return commands.registerCommand(Commands.ShowRunInsights, (resource?: Uri) =>
      this.execute(resource),
    );
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace != null) {
      await this.webview.show(workspace.uri.fsPath);
    }
  }
}
