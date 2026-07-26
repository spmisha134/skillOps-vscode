export const Commands = {
  CreateCodexSkill: 'skillops.createCodexSkill',
  CreateClaudeSkill: 'skillops.createClaudeSkill',
  CreateGeminiSkill: 'skillops.createGeminiSkill',
  ShowRunInsights: 'skillops.showRunInsights',
} as const;

export type Command = (typeof Commands)[keyof typeof Commands];
