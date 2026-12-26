import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { SkillPlatform } from '../models/skill';
import { platformSkillsRoot } from '../copy/skillPaths';
import { VALIDATION_PATHS } from './constants';
import type {
  FileState,
  SkillFiles,
  SkillValidationContext,
  SkillValidationResult,
} from './models';
import { DEFAULT_RULES, type SkillRule } from './rules';

const fileState = async (filePath: string): Promise<FileState> => {
  const stat = await fs.stat(filePath).catch(() => undefined);
  if (stat === undefined) return { kind: 'missing' };
  if (!stat.isFile()) return { kind: 'notFile' };
  return { kind: 'file', content: await fs.readFile(filePath, 'utf8') };
};

const loadFiles = async (skillDirectory: string): Promise<SkillFiles> => {
  const read = (file: string) => fileState(path.join(skillDirectory, file));
  const references = [
    VALIDATION_PATHS.instructionsReference,
    VALIDATION_PATHS.validationReference,
    VALIDATION_PATHS.examplesReference,
  ];
  const [skillMd, openAiYaml, ...referenceStates] = await Promise.all([
    read(VALIDATION_PATHS.skillMd),
    read(VALIDATION_PATHS.openAiYaml),
    ...references.map(read),
  ]);
  return {
    skillMd: skillMd?.kind === 'file' ? skillMd.content : undefined,
    openAiYaml,
    references: Object.fromEntries(
      references.map((file, index) => [file, referenceStates[index] ?? { kind: 'missing' }]),
    ),
  };
};

/** Validates one skill folder. Reads files only; never changes them. */
export const validateSkill = async (
  context: SkillValidationContext,
  rules: readonly SkillRule[] = DEFAULT_RULES,
): Promise<SkillValidationResult> => {
  const files = await loadFiles(context.skillDirectory);
  return {
    skillName: path.basename(context.skillDirectory),
    skillDirectory: context.skillDirectory,
    issues: rules.flatMap((rule) => rule(context, files)),
  };
};

/** Skill folders directly under the platform's skills root, sorted by name. Symlinks are skipped. */
export const skillDirectories = async (
  projectRoot: string,
  platform: SkillPlatform,
): Promise<readonly string[]> => {
  const root = platformSkillsRoot(projectRoot, platform);
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name))
    .sort((left, right) => left.localeCompare(right));
};

/** The skill folder containing `selected`, when it lies inside the platform's skills root. */
export const enclosingSkill = (
  projectRoot: string,
  platform: SkillPlatform,
  selected: string,
): string | undefined => {
  const root = platformSkillsRoot(projectRoot, platform);
  const relative = path.relative(root, path.resolve(selected));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return undefined;
  const [folder] = relative.split(path.sep);
  return folder ? path.join(root, folder) : undefined;
};
