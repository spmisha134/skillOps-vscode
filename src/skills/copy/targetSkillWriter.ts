import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { COPY_MESSAGES, COPY_STAGING } from './constants';
import type { ConvertedSkill } from './models';
import { isContainedRelativePath } from './skillPaths';

const OWNER_EXECUTE_MASK = 0o111;

const safeResolve = (root: string, relativePath: string): string => {
  if (!isContainedRelativePath(relativePath)) {
    throw new Error(COPY_MESSAGES.unsafeTargetPath(relativePath));
  }
  const resolved = path.resolve(root, relativePath);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(COPY_MESSAGES.unsafeTargetPath(relativePath));
  }
  return resolved;
};

const removeTree = (target: string): Promise<void> =>
  fs.rm(target, { recursive: true, force: true });

const preserveExecutable = async (file: string): Promise<void> => {
  try {
    const { mode } = await fs.stat(file);
    await fs.chmod(file, mode | OWNER_EXECUTE_MASK);
  } catch {
    /* Filesystems without permission bits keep the default mode. */
  }
};

/**
 * Materializes the converted skill in a uniquely named staging directory inside
 * the target root so the final move stays on one filesystem.
 */
export const writeStagedSkill = async (
  targetRoot: string,
  skill: ConvertedSkill,
): Promise<string> => {
  await fs.mkdir(targetRoot, { recursive: true });
  const staging = path.join(targetRoot, `${COPY_STAGING.stagePrefix}${randomUUID()}`);
  await fs.mkdir(staging);
  try {
    await [...skill.directories]
      .sort((left, right) => left.split('/').length - right.split('/').length)
      .reduce(
        (previous, relativePath) =>
          previous.then(() => fs.mkdir(safeResolve(staging, relativePath), { recursive: true })),
        Promise.resolve<unknown>(undefined),
      );

    await [...skill.files].reduce(
      (previous, [relativePath, bytes]) =>
        previous.then(async () => {
          const file = safeResolve(staging, relativePath);
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, bytes);
          if (skill.executableFiles.has(relativePath)) await preserveExecutable(file);
        }),
      Promise.resolve(),
    );
    return staging;
  } catch (error) {
    await removeTree(staging);
    throw error;
  }
};

const exists = async (target: string): Promise<boolean> =>
  fs
    .stat(target)
    .then(() => true)
    .catch(() => false);

/**
 * Moves a staged skill into its destination, keeping the previous destination
 * recoverable until the move succeeds.
 */
export const installStagedSkill = async (
  staging: string,
  destination: string,
  replace: boolean,
): Promise<void> => {
  const destinationExists = await exists(destination);
  if (destinationExists && !replace) {
    await removeTree(staging);
    throw new Error(COPY_MESSAGES.destinationExists(path.basename(destination)));
  }

  const backup = destinationExists
    ? path.join(path.dirname(destination), `${COPY_STAGING.backupPrefix}${randomUUID()}`)
    : undefined;
  try {
    if (backup) await fs.rename(destination, backup);
    await fs.rename(staging, destination);
    if (backup) await removeTree(backup);
  } catch (error) {
    if (backup && !(await exists(destination)) && (await exists(backup))) {
      await fs.rename(backup, destination).catch(() => undefined);
    }
    await removeTree(staging);
    throw error;
  }
};

export const discardStagedSkill = (staging: string): Promise<void> => removeTree(staging);
