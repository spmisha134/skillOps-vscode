export const Commands = {
  CreateCodexSkill: 'skillops.createCodexSkill',
  CreateClaudeSkill: 'skillops.createClaudeSkill',
  CreateGeminiSkill: 'skillops.createGeminiSkill',
  ShowCodexRunInsights: 'skillops.showRunInsights',
  ShowClaudeRunInsights: 'skillops.showClaudeRunInsights',
  ShowGeminiRunInsights: 'skillops.showGeminiRunInsights',
} as const;

export type Command = (typeof Commands)[keyof typeof Commands];
