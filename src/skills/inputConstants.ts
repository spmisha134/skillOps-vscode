export const SKILL_INPUT = {
  title: 'New SkillOps',
  namePrompt: 'Skill name',
  descriptionPrompt: 'Description',
  optionalFoldersTitle: 'Optional support folders',
  scriptsKey: 'scripts',
  assetsKey: 'assets',
} as const;

export const INPUT_MESSAGES = {
  nameRequired: 'Skill name is required.',
  invalidName: 'Skill name is invalid.',
  descriptionRequired: 'Description is required.',
} as const;
