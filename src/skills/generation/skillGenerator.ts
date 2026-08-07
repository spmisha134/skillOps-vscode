import skillTemplate from '../templates/SKILL.md';
import instructionsTemplate from '../templates/references/instructions.md';
import validationTemplate from '../templates/references/validation.md';
import examplesTemplate from '../templates/references/examples.md';
import openAiTemplate from '../templates/agents/openai.yaml';
import { SKILL_PATHS } from './constants';
import { SKILL_PLATFORMS } from '../models/skill';
import type { SkillGenerationEntry, SkillGenerationPlan } from '../models/generation';
import type { SkillDefinition, SkillPlatform } from '../models/skill';
import { normalizeSkillName } from './nameNormalizer';

export { normalizeSkillName } from './nameNormalizer';

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function quoteYaml(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export type SkillIdentity = Pick<SkillDefinition, 'name' | 'description'>;

export function defaultPrompt(definition: SkillIdentity): string {
  const description = definition.description.trim().replace(/\.+$/, '');
  const fragment = description
    ? (description.at(0)?.toLowerCase() ?? '') + description.slice(1)
    : '';
  return (
    `Use $${normalizeSkillName(definition.name)} to ${fragment}. ` +
    'Follow the workflow in references/instructions.md, ' +
    'validate using references/validation.md, and use references/examples.md when examples are needed.'
  );
}

function render(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{([a-z_]+)\}\}/g, (_, key: string) => values[key] ?? '');
}

export function renderOpenAiAgent(definition: SkillIdentity): string {
  return render(openAiTemplate, {
    display_name: quoteYaml(definition.name.trim()),
    short_description: quoteYaml(definition.description.trim()),
    default_prompt: quoteYaml(defaultPrompt(definition)),
  });
}

export function planSkillGeneration(
  platform: SkillPlatform,
  definition: SkillDefinition,
): SkillGenerationPlan {
  const normalizedName = normalizeSkillName(definition.name);
  const skillRelativePath = [
    SKILL_PLATFORMS[platform].projectDirectory,
    SKILL_PATHS.skillsDirectory,
    normalizedName,
  ].join('/');
  const entries: SkillGenerationEntry[] = [
    {
      kind: 'file',
      relativePath: SKILL_PATHS.skillFile,
      content: render(skillTemplate, {
        name: oneLine(normalizedName),
        description: oneLine(definition.description),
      }),
    },
    {
      kind: 'file',
      relativePath: SKILL_PATHS.instructionsReference,
      content: instructionsTemplate,
    },
    {
      kind: 'file',
      relativePath: SKILL_PATHS.validationReference,
      content: validationTemplate,
    },
    {
      kind: 'file',
      relativePath: SKILL_PATHS.examplesReference,
      content: examplesTemplate,
    },
    ...(definition.createScriptsDirectory
      ? [{ kind: 'directory' as const, relativePath: SKILL_PATHS.scriptsDirectory }]
      : []),
    ...(definition.createAssetsDirectory
      ? [{ kind: 'directory' as const, relativePath: SKILL_PATHS.assetsDirectory }]
      : []),
    ...(platform === 'codex'
      ? [
          {
            kind: 'file' as const,
            relativePath: SKILL_PATHS.openAiAgent,
            content: renderOpenAiAgent(definition),
          },
        ]
      : []),
  ];
  return { normalizedName, skillRelativePath, entries };
}
