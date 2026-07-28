export type InsightsPlatform = 'codex' | 'claude' | 'gemini';

export const PLATFORM_NAMES: Readonly<Record<InsightsPlatform, string>> = {
  codex: 'Codex',
  claude: 'Claude',
  gemini: 'Gemini',
};
