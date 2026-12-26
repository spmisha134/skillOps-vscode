export const VALIDATION_PATHS = {
  skillsDirectory: 'skills',
  skillMd: 'SKILL.md',
  instructionsReference: 'references/instructions.md',
  validationReference: 'references/validation.md',
  examplesReference: 'references/examples.md',
  openAiYaml: 'agents/openai.yaml',
} as const;

export const VALIDATION_LIMITS = {
  /** A SKILL.md above this is a warning: details belong in references. */
  maxSkillMdCharacters: 1200,
} as const;

export const VALIDATION_MESSAGES = {
  location: (folder: string) => `Skill folder must be under ${folder}.`,
  skillMdRequired: 'SKILL.md is required.',
  frontMatter: 'SKILL.md must start with YAML front matter.',
  name: 'SKILL.md front matter must include name.',
  description: 'SKILL.md front matter must include a non-blank description.',
  large: 'SKILL.md is larger than expected.',
  referenceRequired: (file: string) => `${file} is required.`,
  referenceBlank: (file: string) => `${file} must not be blank.`,
  checklist: (file: string) => `${file} must contain checklist items.`,
  examples: (file: string) => `${file} must contain good and bad example sections.`,
  instructionDiscovery:
    'SKILL.md must require project instruction discovery for AGENTS.md, CLAUDE.md, and GEMINI.md variants.',
  folderName: 'Skill folder name must be normalized and safe.',
  openAiRequired: (file: string) => `${file} is required.`,
  openAiNotFile: (file: string) => `${file} must be a file.`,
  openAiField: (file: string, field: string) => `${file} must contain ${field}.`,
  openAiPrompt: (file: string, skillName: string) =>
    `${file} default_prompt must reference $${skillName}.`,
} as const;
