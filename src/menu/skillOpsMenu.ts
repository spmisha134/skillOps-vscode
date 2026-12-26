import { Commands, type Command } from '../constants.commands';

/**
 * The one SkillOps menu. The Explorer right-click `SkillOps` submenu (package.json)
 * and the Activity Bar sidebar both follow it, and a contract test keeps them
 * identical. Change a menu here and in package.json together.
 */
export interface MenuCommand {
  readonly kind: 'command';
  readonly label: string;
  readonly command: Command;
  readonly icon: string;
}

export interface MenuGroup {
  readonly kind: 'group';
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly children: readonly MenuEntry[];
}

export type MenuEntry = MenuCommand | MenuGroup;

const command = (label: string, id: Command, icon: string): MenuCommand => ({
  kind: 'command',
  label,
  command: id,
  icon,
});

const group = (
  id: string,
  label: string,
  icon: string,
  children: readonly MenuEntry[],
): MenuGroup => ({ kind: 'group', id, label, icon, children });

const sessions = (id: string, newSession: Command, resume: Command, fork: Command): MenuGroup =>
  group(id, 'Sessions', 'comment-discussion', [
    command('New Session', newSession, 'add'),
    command('Resume Session', resume, 'debug-continue'),
    command('Fork Session', fork, 'repo-forked'),
  ]);

const skills = (id: string, create: Command, validate: Command): MenuGroup =>
  group(id, 'Skills', 'book', [
    command('Create Skill', create, 'add'),
    command('Validate Skills', validate, 'checklist'),
  ]);

// Same order as the IntelliJ plugin's rendered Tools → SkillOps menu.
export const SKILLOPS_MENU: readonly MenuEntry[] = [
  group('skillops.explorer.codex', 'Codex', 'sparkle', [
    command('Safety Rules…', Commands.CodexSafetyRules, 'shield'),
    sessions(
      'skillops.explorer.codex.sessions',
      Commands.NewCodexSession,
      Commands.ResumeCodexSession,
      Commands.ForkCodexSession,
    ),
    skills(
      'skillops.explorer.codex.skills',
      Commands.CreateCodexSkill,
      Commands.ValidateCodexSkills,
    ),
    command('Show Memory', Commands.ShowCodexMemory, 'notebook'),
    command('Show Run Insights', Commands.ShowCodexRunInsights, 'graph'),
  ]),
  group('skillops.explorer.claude', 'Claude', 'sparkle', [
    command('Safety Rules…', Commands.ClaudeSafetyRules, 'shield'),
    sessions(
      'skillops.explorer.claude.sessions',
      Commands.NewClaudeSession,
      Commands.ResumeClaudeSession,
      Commands.ForkClaudeSession,
    ),
    skills(
      'skillops.explorer.claude.skills',
      Commands.CreateClaudeSkill,
      Commands.ValidateClaudeSkills,
    ),
    command('Show Memory', Commands.ShowClaudeMemory, 'notebook'),
    command('Show Run Insights', Commands.ShowClaudeRunInsights, 'graph'),
  ]),
  group('skillops.explorer.gemini', 'Gemini', 'sparkle', [
    command('Safety Rules…', Commands.GeminiSafetyRules, 'shield'),
    skills(
      'skillops.explorer.gemini.skills',
      Commands.CreateGeminiSkill,
      Commands.ValidateGeminiSkills,
    ),
    command('Show Run Insights', Commands.ShowGeminiRunInsights, 'graph'),
  ]),
  command('Copy Skills', Commands.CopySkills, 'files'),
];
