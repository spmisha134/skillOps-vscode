export const Commands = {
  CreateCodexSkill: 'skillops.createCodexSkill',
  CreateClaudeSkill: 'skillops.createClaudeSkill',
  CreateGeminiSkill: 'skillops.createGeminiSkill',
  ValidateCodexSkills: 'skillops.validateCodexSkills',
  ValidateClaudeSkills: 'skillops.validateClaudeSkills',
  ValidateGeminiSkills: 'skillops.validateGeminiSkills',
  ShowCodexRunInsights: 'skillops.showRunInsights',
  ShowClaudeRunInsights: 'skillops.showClaudeRunInsights',
  ShowGeminiRunInsights: 'skillops.showGeminiRunInsights',
  NewCodexSession: 'skillops.newCodexSession',
  NewClaudeSession: 'skillops.newClaudeSession',
  ResumeCodexSession: 'skillops.resumeCodexSession',
  ResumeClaudeSession: 'skillops.resumeClaudeSession',
  ForkCodexSession: 'skillops.forkCodexSession',
  ForkClaudeSession: 'skillops.forkClaudeSession',
  CopySkills: 'skillops.copySkills',
} as const;

export type Command = (typeof Commands)[keyof typeof Commands];
