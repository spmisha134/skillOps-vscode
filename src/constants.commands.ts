export const Commands = {
  CreateCodexSkill: 'skillops.createCodexSkill',
  CreateClaudeSkill: 'skillops.createClaudeSkill',
  CreateGeminiSkill: 'skillops.createGeminiSkill',
  ShowCodexRunInsights: 'skillops.showRunInsights',
  ShowClaudeRunInsights: 'skillops.showClaudeRunInsights',
  ShowGeminiRunInsights: 'skillops.showGeminiRunInsights',
  ResumeCodexSession: 'skillops.resumeCodexSession',
  ResumeClaudeSession: 'skillops.resumeClaudeSession',
  CopySkills: 'skillops.copySkills',
} as const;

export type Command = (typeof Commands)[keyof typeof Commands];
