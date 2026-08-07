import { promises as fs } from 'node:fs';
import path from 'node:path';
import { normalizeSkillName } from '../generation/nameNormalizer';
import { COPY_MESSAGES, COPY_STAGING } from './constants';
import type {
  SkillConflictPolicy,
  SkillConflictResolver,
  SkillCopyItemResult,
  SkillCopyRequest,
  SkillCopyResult,
} from './models';
import { convertSkill } from './platformSkillConverter';
import { validateConvertedSkill } from './platformSkillValidator';
import { platformSkillsRoot } from './skillPaths';
import { readPortableSkill } from './sourceSkillReader';
import { discardStagedSkill, installStagedSkill, writeStagedSkill } from './targetSkillWriter';

const exists = (target: string): Promise<boolean> =>
  fs
    .stat(target)
    .then(() => true)
    .catch(() => false);

const errorMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : 'unknown error';

const availableName = async (targetRoot: string, baseName: string): Promise<string> => {
  const next = async (suffix: number): Promise<string> => {
    const candidate = `${baseName}-${suffix}`;
    return (await exists(path.join(targetRoot, candidate))) ? next(suffix + 1) : candidate;
  };
  return next(COPY_STAGING.renameStartSuffix);
};

const resolvePolicy = async (
  requested: SkillConflictPolicy,
  sourceName: string,
  destination: string,
  resolveConflict: SkillConflictResolver,
): Promise<SkillConflictPolicy> =>
  requested === 'ask' ? await resolveConflict(sourceName, destination) : requested;

const copyOne = async (
  sourceName: string,
  sourceRoot: string,
  targetRoot: string,
  request: SkillCopyRequest,
  resolveConflict: SkillConflictResolver,
): Promise<SkillCopyItemResult> => {
  if (normalizeSkillName(sourceName) !== sourceName) {
    throw new Error(COPY_MESSAGES.unsafeSourceName(sourceName));
  }
  const source = path.resolve(sourceRoot, sourceName);
  if (path.dirname(source) !== sourceRoot) {
    throw new Error(COPY_MESSAGES.unsafeSourcePath(sourceName));
  }

  const portable = await readPortableSkill(source, request.sourcePlatform);
  const baseName = normalizeSkillName(portable.folderName);
  const initialDestination = path.join(targetRoot, baseName);

  const conflicted = await exists(initialDestination);
  const policy: SkillConflictPolicy = conflicted
    ? await resolvePolicy(request.conflictPolicy, sourceName, initialDestination, resolveConflict)
    : 'skip';
  if (conflicted && (policy === 'skip' || policy === 'ask')) {
    return { sourceName, targetName: baseName, targetPath: initialDestination, status: 'skipped' };
  }

  const renamed = conflicted && policy === 'rename';
  const targetName = renamed ? await availableName(targetRoot, baseName) : baseName;
  const destination = path.join(targetRoot, targetName);

  const converted = convertSkill(portable, request.targetPlatform, targetName);
  const issues = validateConvertedSkill(converted, request.targetPlatform, targetName);
  if (issues.length) throw new Error(issues.join(' '));

  const staging = await writeStagedSkill(targetRoot, converted);
  const replacing = !renamed && conflicted;
  try {
    await installStagedSkill(staging, destination, replacing);
  } catch (error) {
    await discardStagedSkill(staging);
    throw error;
  }

  return {
    sourceName,
    targetName,
    targetPath: destination,
    status: renamed ? 'renamed' : replacing ? 'replaced' : 'copied',
  };
};

/**
 * Copies and converts each selected skill as an independent transaction: one
 * failure never rolls back or blocks the other selected skills.
 */
export const copySkills = async (
  request: SkillCopyRequest,
  resolveConflict: SkillConflictResolver = () => 'skip',
): Promise<SkillCopyResult> => {
  if (request.sourcePlatform === request.targetPlatform) {
    throw new Error(COPY_MESSAGES.samePlatform);
  }
  const projectRoot = path.resolve(request.projectRoot);
  const sourceRoot = platformSkillsRoot(projectRoot, request.sourcePlatform);
  const targetRoot = platformSkillsRoot(projectRoot, request.targetPlatform);
  if (
    !sourceRoot.startsWith(`${projectRoot}${path.sep}`) ||
    !targetRoot.startsWith(`${projectRoot}${path.sep}`)
  ) {
    throw new Error(COPY_MESSAGES.outsideProject);
  }

  const items = await request.sourceSkillNames.reduce<Promise<readonly SkillCopyItemResult[]>>(
    async (previous, sourceName) => {
      const completed = await previous;
      const item = await copyOne(
        sourceName,
        sourceRoot,
        targetRoot,
        request,
        resolveConflict,
      ).catch((error: unknown) => ({
        sourceName,
        status: 'failed' as const,
        issue: errorMessage(error),
      }));
      return [...completed, item];
    },
    Promise.resolve([]),
  );

  return { items };
};
