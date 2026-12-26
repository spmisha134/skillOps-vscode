import { type Disposable, type ExtensionContext, window } from 'vscode';
import { Commands } from './constants.commands';
import { CopySkillsCommand } from './commands/copySkills';
import { CreateSkillCommand } from './commands/createSkill';
import { NewSessionCommand } from './commands/newSession';
import { SkillValidationReporter, ValidateSkillsCommand } from './commands/validateSkills';
import { ResumeSessionCommand } from './commands/resumeSession';
import { ShowRunInsightsCommand } from './commands/showRunInsights';
import { CopySkillsWebviewProvider } from './webviews/copySkills/copySkillsWebview';
import { ResumeSessionWebviewProvider } from './webviews/resumeSession/resumeSessionWebview';
import { RunInsightsWebviewProvider } from './webviews/runInsights/runInsightsWebview';
import { SKILLOPS_SIDEBAR_VIEW_ID, SkillOpsTreeProvider } from './sidebar/skillOpsTree';
import { SkillCreationWebviewProvider } from './webviews/skillCreation/skillCreationWebview';

export class Container implements Disposable {
  private readonly disposables: Disposable[];

  constructor(context: ExtensionContext) {
    const runInsightsWebview = new RunInsightsWebviewProvider(context.extensionUri);
    const sidebar = new SkillOpsTreeProvider();
    const validationReporter = new SkillValidationReporter();
    const skillCreationWebview = new SkillCreationWebviewProvider(
      context.extensionUri,
      validationReporter,
    );
    const copySkillsWebview = new CopySkillsWebviewProvider(context.extensionUri);
    const codexSessionWebview = new ResumeSessionWebviewProvider(context.extensionUri, 'codex');
    const claudeSessionWebview = new ResumeSessionWebviewProvider(context.extensionUri, 'claude');
    const codexForkWebview = new ResumeSessionWebviewProvider(
      context.extensionUri,
      'codex',
      'fork',
    );
    const claudeForkWebview = new ResumeSessionWebviewProvider(
      context.extensionUri,
      'claude',
      'fork',
    );

    this.disposables = [
      runInsightsWebview,
      skillCreationWebview,
      copySkillsWebview,
      codexSessionWebview,
      claudeSessionWebview,
      codexForkWebview,
      claudeForkWebview,
      validationReporter,
      new CopySkillsCommand(Commands.CopySkills, copySkillsWebview).register(),
      new ResumeSessionCommand(Commands.ResumeCodexSession, codexSessionWebview).register(),
      new ResumeSessionCommand(Commands.ResumeClaudeSession, claudeSessionWebview).register(),
      new ResumeSessionCommand(Commands.ForkCodexSession, codexForkWebview).register(),
      new ResumeSessionCommand(Commands.ForkClaudeSession, claudeForkWebview).register(),
      new NewSessionCommand(Commands.NewCodexSession, 'codex').register(),
      new NewSessionCommand(Commands.NewClaudeSession, 'claude').register(),
      window.registerTreeDataProvider(SKILLOPS_SIDEBAR_VIEW_ID, sidebar),
      new CreateSkillCommand(Commands.CreateCodexSkill, 'codex', skillCreationWebview).register(),
      new CreateSkillCommand(Commands.CreateClaudeSkill, 'claude', skillCreationWebview).register(),
      new CreateSkillCommand(Commands.CreateGeminiSkill, 'gemini', skillCreationWebview).register(),
      new ValidateSkillsCommand(
        Commands.ValidateCodexSkills,
        'codex',
        validationReporter,
      ).register(),
      new ValidateSkillsCommand(
        Commands.ValidateClaudeSkills,
        'claude',
        validationReporter,
      ).register(),
      new ValidateSkillsCommand(
        Commands.ValidateGeminiSkills,
        'gemini',
        validationReporter,
      ).register(),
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
