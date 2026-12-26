import path from 'node:path';
import { normalizeSkillName } from '../generation/nameNormalizer';
import { SKILL_PLATFORMS } from '../models/skill';
import { VALIDATION_LIMITS, VALIDATION_MESSAGES, VALIDATION_PATHS } from './constants';
import type { FileState, SkillFiles, SkillValidationContext, SkillValidationIssue } from './models';

export type SkillRule = (
  context: SkillValidationContext,
  files: SkillFiles,
) => readonly SkillValidationIssue[];

const error = (message: string, filePath?: string): SkillValidationIssue => ({
  severity: 'error',
  message,
  filePath,
});
const warning = (message: string, filePath?: string): SkillValidationIssue => ({
  severity: 'warning',
  message,
  filePath,
});

const skillMdPath = (context: SkillValidationContext): string =>
  path.join(context.skillDirectory, VALIDATION_PATHS.skillMd);

/** Front matter as `key: value` pairs, or undefined when SKILL.md does not start with it. */
export const frontMatter = (content: string): ReadonlyMap<string, string> | undefined => {
  const lines = content.split(/\r?\n/);
  if (lines[0] !== '---') return undefined;
  const closing = lines.slice(1).indexOf('---');
  if (closing < 0) return undefined;
  return new Map(
    lines
      .slice(1, closing + 1)
      .map((line) => [line.indexOf(':'), line] as const)
      .filter(([separator]) => separator > 0)
      .map(([separator, line]) => [
        line.slice(0, separator).trim(),
        line.slice(separator + 1).trim(),
      ]),
  );
};

const skillLocation: SkillRule = (context) => {
  const projectDirectory = SKILL_PLATFORMS[context.platform].projectDirectory;
  const root = path.resolve(
    context.projectRoot,
    projectDirectory,
    VALIDATION_PATHS.skillsDirectory,
  );
  return path.dirname(path.resolve(context.skillDirectory)) === root
    ? []
    : [
        error(
          VALIDATION_MESSAGES.location(`${projectDirectory}/${VALIDATION_PATHS.skillsDirectory}/`),
          context.skillDirectory,
        ),
      ];
};

const skillMdExists: SkillRule = (context, files) =>
  files.skillMd === undefined
    ? [error(VALIDATION_MESSAGES.skillMdRequired, skillMdPath(context))]
    : [];

const frontMatterRule: SkillRule = (context, files) =>
  files.skillMd === undefined || frontMatter(files.skillMd) !== undefined
    ? []
    : [error(VALIDATION_MESSAGES.frontMatter, skillMdPath(context))];

const requiredFields: SkillRule = (context, files) => {
  const fields = files.skillMd === undefined ? undefined : frontMatter(files.skillMd);
  if (fields === undefined) return [];
  return (
    [
      ['name', VALIDATION_MESSAGES.name],
      ['description', VALIDATION_MESSAGES.description],
    ] as const
  )
    .filter(([key]) => !fields.get(key))
    .map(([, message]) => error(message, skillMdPath(context)));
};

const smallSkillMd: SkillRule = (context, files) =>
  files.skillMd !== undefined && files.skillMd.length > VALIDATION_LIMITS.maxSkillMdCharacters
    ? [warning(VALIDATION_MESSAGES.large, skillMdPath(context))]
    : [];

const REFERENCE_CHECKS: readonly {
  readonly file: string;
  readonly isValid: (content: string) => boolean;
  readonly message: (file: string) => string;
}[] = [
  {
    file: VALIDATION_PATHS.instructionsReference,
    isValid: (content) => content.trim().length > 0,
    message: VALIDATION_MESSAGES.referenceBlank,
  },
  {
    file: VALIDATION_PATHS.validationReference,
    isValid: (content) => content.includes('- [ ]'),
    message: VALIDATION_MESSAGES.checklist,
  },
  {
    file: VALIDATION_PATHS.examplesReference,
    isValid: (content) => {
      const lower = content.toLowerCase();
      return lower.includes('## good example') && lower.includes('## bad example');
    },
    message: VALIDATION_MESSAGES.examples,
  },
];

const requiredReferences: SkillRule = (context, files) =>
  REFERENCE_CHECKS.flatMap(({ file, isValid, message }) => {
    const filePath = path.join(context.skillDirectory, file);
    const state: FileState = files.references[file] ?? { kind: 'missing' };
    if (state.kind !== 'file')
      return [error(VALIDATION_MESSAGES.referenceRequired(file), filePath)];
    if (state.content.length === 0)
      return [error(VALIDATION_MESSAGES.referenceBlank(file), filePath)];
    return isValid(state.content) ? [] : [error(message(file), filePath)];
  });

const INSTRUCTION_VARIANTS = [
  ['AGENTS.md', 'agents.md'],
  ['CLAUDE.md', 'claude.md'],
  ['GEMINI.md', 'gemini.md'],
] as const;

const projectInstructionDiscovery: SkillRule = (context, files) => {
  const content = files.skillMd;
  if (content === undefined) return [];
  return INSTRUCTION_VARIANTS.every((variants) => variants.every((name) => content.includes(name)))
    ? []
    : [error(VALIDATION_MESSAGES.instructionDiscovery, skillMdPath(context))];
};

const safeFolderName: SkillRule = (context) => {
  const folder = path.basename(context.skillDirectory);
  let normalized: string | undefined;
  try {
    normalized = normalizeSkillName(folder);
  } catch {
    normalized = undefined;
  }
  return folder === normalized
    ? []
    : [error(VALIDATION_MESSAGES.folderName, context.skillDirectory)];
};

const OPENAI_FIELDS = ['display_name:', 'short_description:', 'default_prompt:'] as const;

/** `agents/openai.yaml` is Codex metadata; Claude Code and Gemini CLI skills do not use it. */
const openAiYaml: SkillRule = (context, files) => {
  if (context.platform !== 'codex') return [];
  const file = VALIDATION_PATHS.openAiYaml;
  const filePath = path.join(context.skillDirectory, file);
  const state = files.openAiYaml ?? { kind: 'missing' };
  if (state.kind === 'missing') return [error(VALIDATION_MESSAGES.openAiRequired(file), filePath)];
  if (state.kind === 'notFile') return [error(VALIDATION_MESSAGES.openAiNotFile(file), filePath)];
  const { content } = state;
  const skillName = path.basename(context.skillDirectory);
  return [
    ...(content.split(/\r?\n/).some((line) => line.trim() === 'interface:')
      ? []
      : [error(VALIDATION_MESSAGES.openAiField(file, 'interface:'), filePath)]),
    ...OPENAI_FIELDS.filter((field) => !content.includes(field)).map((field) =>
      error(VALIDATION_MESSAGES.openAiField(file, field), filePath),
    ),
    ...(content.includes(`$${skillName}`)
      ? []
      : [error(VALIDATION_MESSAGES.openAiPrompt(file, skillName), filePath)]),
  ];
};

/** Same rules, order, and messages as the IntelliJ plugin. */
export const DEFAULT_RULES: readonly SkillRule[] = [
  skillLocation,
  skillMdExists,
  frontMatterRule,
  requiredFields,
  smallSkillMd,
  requiredReferences,
  projectInstructionDiscovery,
  safeFolderName,
  openAiYaml,
];
