import path from 'node:path';
import { SKILL_PATHS } from '../generation/constants';
import { SKILL_PLATFORMS, type SkillPlatform } from '../models/skill';

/** Absolute `<project>/<platform-root>/skills` directory for a platform. */
export const platformSkillsRoot = (projectRoot: string, platform: SkillPlatform): string =>
  path.resolve(
    projectRoot,
    SKILL_PLATFORMS[platform].projectDirectory,
    SKILL_PATHS.skillsDirectory,
  );

/** Skill-relative paths are always POSIX so conversion output is host-independent. */
export const toPosixRelative = (root: string, target: string): string =>
  path.relative(root, target).split(path.sep).join('/');

export const isContainedRelativePath = (relativePath: string): boolean =>
  relativePath !== '' &&
  !path.isAbsolute(relativePath) &&
  !relativePath.split('/').some((segment) => segment === '..');
