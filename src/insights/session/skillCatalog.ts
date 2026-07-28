import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PLATFORM_SKILL_PATHS } from '../constants';
import type { InsightsPlatform } from '../platform';

export interface SkillDiscoveryResult {
  readonly skills: readonly string[];
  readonly status: 'available' | 'none';
}

export const discoverSkills = async (
  projectRoot: string,
  platform: InsightsPlatform = 'codex',
): Promise<SkillDiscoveryResult> => {
  try {
    const entries = await fs.readdir(path.join(projectRoot, ...PLATFORM_SKILL_PATHS[platform]), {
      withFileTypes: true,
    });
    const skills = entries
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name)
      .sort();
    return {
      skills,
      status: skills.length === 0 ? 'none' : 'available',
    };
  } catch {
    return { skills: [], status: 'none' };
  }
};
