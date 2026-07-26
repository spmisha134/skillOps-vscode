export const SKILL_PLATFORMS = {
  codex: { displayName: 'Codex', projectDirectory: '.agents' },
  claude: { displayName: 'Claude', projectDirectory: '.claude' },
  gemini: { displayName: 'Gemini', projectDirectory: '.gemini' },
} as const;

export type SkillPlatform = keyof typeof SKILL_PLATFORMS;

export interface SkillDefinition {
  readonly name: string;
  readonly description: string;
  readonly createScriptsDirectory: boolean;
  readonly createAssetsDirectory: boolean;
}
