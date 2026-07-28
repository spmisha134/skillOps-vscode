import { type Disposable, type ExtensionContext, window } from 'vscode';
import { Commands } from './constants.commands';
import { CreateSkillCommand } from './commands/createSkill';
import { ShowRunInsightsCommand } from './commands/showRunInsights';
import { RunInsightsWebviewProvider } from './webviews/runInsights/runInsightsWebview';
import { SKILLOPS_SIDEBAR_VIEW_ID, SkillOpsTreeProvider } from './sidebar/skillOpsTree';
import { SkillCreationWebviewProvider } from './webviews/skillCreation/skillCreationWebview';

export class Container implements Disposable {
  private readonly disposables: Disposable[];

  constructor(context: ExtensionContext) {
    const runInsightsWebview = new RunInsightsWebviewProvider(context.extensionUri);
    const sidebar = new SkillOpsTreeProvider();
    const skillCreationWebview = new SkillCreationWebviewProvider(context.extensionUri);

    this.disposables = [
      runInsightsWebview,
      skillCreationWebview,
      window.registerTreeDataProvider(SKILLOPS_SIDEBAR_VIEW_ID, sidebar),
      new CreateSkillCommand(Commands.CreateCodexSkill, 'codex', skillCreationWebview).register(),
      new CreateSkillCommand(Commands.CreateClaudeSkill, 'claude', skillCreationWebview).register(),
      new CreateSkillCommand(Commands.CreateGeminiSkill, 'gemini', skillCreationWebview).register(),
      new ShowRunInsightsCommand(
        Commands.ShowCodexRunInsights,
        'codex',
        runInsightsWebview,
      ).register(),
      new ShowRunInsightsCommand(
        Commands.ShowClaudeRunInsights,
        'claude',
        runInsightsWebview,
      ).register(),
      new ShowRunInsightsCommand(
        Commands.ShowGeminiRunInsights,
        'gemini',
        runInsightsWebview,
      ).register(),
    ];
  }

  dispose(): void {
    this.disposables.splice(0).forEach((disposable) => disposable.dispose());
  }
}
