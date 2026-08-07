import { promises as fs } from 'node:fs';
import path from 'node:path';
import { SKILL_PATHS } from '../generation/constants';
import { normalizeSkillName } from '../generation/nameNormalizer';
import type { SkillPlatform } from '../models/skill';
import { COPY_MESSAGES } from './constants';
import type { DiscoveredSkill } from './models';
import { parseSkillMarkdown } from './skillMarkdown';
import { platformSkillsRoot } from './skillPaths';

const invalid = (folderName: string, skillPath: string, issue: string): DiscoveredSkill => ({
  folderName,
  path: skillPath,
  isValid: false,
  issue,
});

const isNormalized = (folderName: string): boolean => {
  try {
    return normalizeSkillName(folderName) === folderName;
  } catch {
    return false;
  }
};

const inspect = async (skillPath: string, isSymbolicLink: boolean): Promise<DiscoveredSkill> => {
  const folderName = path.basename(skillPath);
  if (isSymbolicLink) return invalid(folderName, skillPath, COPY_MESSAGES.symbolicLinkSkill);
  if (!isNormalized(folderName)) {
    return invalid(folderName, skillPath, COPY_MESSAGES.unnormalizedFolder);
  }

  let content: string;
  try {
    content = await fs.readFile(path.join(skillPath, SKILL_PATHS.skillFile), 'utf8');
  } catch {
    return invalid(folderName, skillPath, COPY_MESSAGES.missingSkillFile);
  }

  const frontMatter = parseSkillMarkdown(content);
  if (!frontMatter) return invalid(folderName, skillPath, COPY_MESSAGES.missingFrontMatter);
  if (!frontMatter.name.trim()) return invalid(folderName, skillPath, COPY_MESSAGES.missingName);
  if (!frontMatter.description.trim()) {
    return invalid(folderName, skillPath, COPY_MESSAGES.missingDescription);
  }
  return { folderName, displayName: frontMatter.name, path: skillPath, isValid: true };
};

/**
 * Lists direct child directories of a platform skills root. Nested directories
 * are part of their parent skill, never separate skills, and nothing is mutated.
 */
export const discoverPlatformSkills = async (
  projectRoot: string,
  platform: SkillPlatform,
): Promise<readonly DiscoveredSkill[]> => {
  const root = platformSkillsRoot(projectRoot, platform);
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }

  const skills = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => inspect(path.join(root, entry.name), entry.isSymbolicLink())),
  );
  return [...skills].sort((left, right) =>
    left.folderName.localeCompare(right.folderName, undefined, { sensitivity: 'accent' }),
  );
};
