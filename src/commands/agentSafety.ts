import type { Disposable, Uri } from 'vscode';
import { commands } from 'vscode';
import { runSafetyRuleWorkflow } from '../agentConfig/agentConfigWorkflows';
import { agentHomes } from '../agentConfig/agentHomes';
import type { AgentKind } from '../agentConfig/models';
import type { SafeConfigurationWriter } from '../agentConfig/safeConfigurationWriter';
import type { Command } from '../constants.commands';
import { readInsightsSettings } from '../insights/settings/vscodeInsightsSettings';
import { selectWorkspaceFolder } from '../system/selectWorkspaceFolder';
import type { AgentSettingsWebviewProvider } from '../webviews/agentSettings/agentSettingsWebview';

/** Safety Rules… under each provider: add one reviewed native restriction. */
export class SafetyRulesCommand {
  constructor(
    private readonly command: Command,
    private readonly agent: AgentKind,
    private readonly writer: SafeConfigurationWriter,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace == null) return;
    await runSafetyRuleWorkflow(
      this.agent,
      workspace.uri.fsPath,
      agentHomes(readInsightsSettings()),
      this.writer,
    );
  }
}

/** Agent Settings & Safety, from the Command Palette like IntelliJ's Find Action entry. */
export class ShowAgentSettingsCommand {
  constructor(
    private readonly command: Command,
    private readonly webview: AgentSettingsWebviewProvider,
  ) {}

  register(): Disposable {
    return commands.registerCommand(this.command, (resource?: Uri) => this.execute(resource));
  }

  async execute(resource?: Uri): Promise<void> {
    const workspace = await selectWorkspaceFolder(resource);
    if (workspace != null) await this.webview.show(workspace);
  }
}
