import { promises as fs } from 'node:fs';
import path from 'node:path';
import { CODEX_PATHS } from '../constants';

export interface SkillDiscoveryResult {
  readonly skills: readonly string[];
  readonly status: 'available' | 'none';
}

export const discoverSkills = async (projectRoot: string): Promise<SkillDiscoveryResult> => {
  try {
    const entries = await fs.readdir(path.join(projectRoot, ...CODEX_PATHS.skills), {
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
