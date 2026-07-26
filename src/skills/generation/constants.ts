export const SKILL_PATHS = {
  skillsDirectory: 'skills',
  skillFile: 'SKILL.md',
  instructionsReference: 'references/instructions.md',
  validationReference: 'references/validation.md',
  examplesReference: 'references/examples.md',
  scriptsDirectory: 'scripts/',
  assetsDirectory: 'assets/',
  openAiAgent: 'agents/openai.yaml',
} as const;

export const GENERATION_MESSAGES = {
  unsupportedName: 'Skill name must contain at least one supported character.',
} as const;
