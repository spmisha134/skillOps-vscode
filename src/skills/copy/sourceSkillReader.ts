import { promises as fs } from 'node:fs';
import path from 'node:path';
import { SKILL_PATHS } from '../generation/constants';
import type { SkillPlatform } from '../models/skill';
import { COPY_MESSAGES } from './constants';
import type { PortableSkill } from './models';
import { parseSkillMarkdown } from './skillMarkdown';
import { isContainedRelativePath, toPosixRelative } from './skillPaths';

const OWNER_EXECUTE_MASK = 0o111;

interface WalkedEntry {
  readonly relativePath: string;
  readonly kind: 'directory' | 'file';
  readonly isExecutable: boolean;
}

const walk = async (root: string, directory: string): Promise<readonly WalkedEntry[]> => {
  const entries = [...(await fs.readdir(directory, { withFileTypes: true }))].sort((left, right) =>
    left.name.localeCompare(right.name),
  );

  const collected = await Promise.all(
    entries.map(async (entry): Promise<readonly WalkedEntry[]> => {
      const absolute = path.join(directory, entry.name);
      const relativePath = toPosixRelative(root, absolute);
      if (!isContainedRelativePath(relativePath)) {
        throw new Error(COPY_MESSAGES.unsafeTargetPath(relativePath));
      }
      if (entry.isSymbolicLink()) throw new Error(COPY_MESSAGES.symbolicLink(relativePath));
      if (entry.isDirectory()) {
        return [
          { relativePath, kind: 'directory', isExecutable: false },
          ...(await walk(root, absolute)),
        ];
      }
      if (!entry.isFile()) throw new Error(COPY_MESSAGES.unsupportedEntry(relativePath));
      const stat = await fs.stat(absolute);
      return [{ relativePath, kind: 'file', isExecutable: (stat.mode & OWNER_EXECUTE_MASK) !== 0 }];
    }),
  );
  return collected.flat();
};

/**
 * Reads a source skill into memory. Symbolic links, escaping paths, and
 * unsupported entry types are rejected instead of being copied blindly.
 */
export const readPortableSkill = async (
  skillDirectory: string,
  platform: SkillPlatform,
): Promise<PortableSkill> => {
  const folderName = path.basename(skillDirectory);
  const stat = await fs.stat(skillDirectory).catch(() => undefined);
  if (!stat?.isDirectory()) throw new Error(COPY_MESSAGES.missingSource(folderName));

  const root = await fs.realpath(skillDirectory);
  const walked = await walk(root, root);
  const files = new Map(
    await Promise.all(
      walked
        .filter((entry) => entry.kind === 'file')
        .map(
          async (entry) =>
            [
              entry.relativePath,
              new Uint8Array(await fs.readFile(path.join(root, entry.relativePath))),
            ] as const,
        ),
    ),
  );

  const frontMatter = parseSkillMarkdown(
    new TextDecoder().decode(files.get(SKILL_PATHS.skillFile) ?? new Uint8Array()),
  );
  if (!frontMatter) throw new Error(COPY_MESSAGES.missingFrontMatter);
  if (!frontMatter.name.trim()) throw new Error(COPY_MESSAGES.missingName);
  if (!frontMatter.description.trim()) throw new Error(COPY_MESSAGES.missingDescription);

  return {
    folderName,
    name: frontMatter.name,
    description: frontMatter.description,
    sourcePlatform: platform,
    files,
    directories: walked
      .filter((entry) => entry.kind === 'directory')
      .map((entry) => entry.relativePath),
    executableFiles: new Set(
      walked.filter((entry) => entry.isExecutable).map((entry) => entry.relativePath),
    ),
    frontMatterFields: frontMatter.fields,
  };
};
