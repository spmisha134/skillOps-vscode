export const COPY_MESSAGES = {
  samePlatform: 'Source and target platforms must be different.',
  outsideProject: 'Skill roots must stay inside the workspace folder.',
  unsafeSourceName: (name: string) => `Unsafe source skill name: ${name}`,
  unsafeSourcePath: (name: string) => `Unsafe source skill path: ${name}`,
  unsafeTargetPath: (relativePath: string) => `Unsafe target path: ${relativePath}`,
  missingSource: (name: string) => `Source skill does not exist: ${name}`,
  symbolicLink: (relativePath: string) => `Symbolic links are not supported: ${relativePath}`,
  unsupportedEntry: (relativePath: string) =>
    `Unsupported filesystem entry cannot be copied: ${relativePath}`,
  destinationExists: (name: string) => `Target skill already exists: ${name}`,
  symbolicLinkSkill: 'Symbolic-link skill directories are not supported.',
  unnormalizedFolder: 'Skill folder name must be normalized and safe.',
  missingSkillFile: 'SKILL.md is required.',
  missingFrontMatter: 'SKILL.md must contain YAML front matter.',
  missingName: 'SKILL.md front matter must include name.',
  missingDescription: 'SKILL.md front matter must include description.',
  wrongName: (expected: string) => `SKILL.md name must be ${expected}.`,
  missingOpenAiAgent: 'agents/openai.yaml is required for Codex.',
  invalidOpenAiAgent: (expected: string) => `agents/openai.yaml is invalid for ${expected}.`,
  residualOpenAiAgent: (platform: string) =>
    `agents/openai.yaml is not valid target metadata for ${platform}.`,
} as const;

export const COPY_STAGING = {
  stagePrefix: '.skillops-stage-',
  backupPrefix: '.skillops-backup-',
  renameStartSuffix: 2,
} as const;
