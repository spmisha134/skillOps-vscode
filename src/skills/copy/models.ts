import type { SkillPlatform } from '../models/skill';

export type SkillConflictPolicy = 'ask' | 'replace' | 'rename' | 'skip';

export type SkillCopyStatus = 'copied' | 'replaced' | 'renamed' | 'skipped' | 'failed';

/** A skill directory found under a source platform root. */
export interface DiscoveredSkill {
  readonly folderName: string;
  readonly displayName?: string;
  readonly path: string;
  readonly isValid: boolean;
  readonly issue?: string;
}

/**
 * Skill payload keyed by POSIX-style skill-relative paths so conversion stays
 * deterministic on every host filesystem.
 */
export interface SkillContents {
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly directories: readonly string[];
  readonly executableFiles: ReadonlySet<string>;
}

/** Platform-independent representation of a source skill. */
export interface PortableSkill extends SkillContents {
  readonly folderName: string;
  readonly name: string;
  readonly description: string;
  readonly sourcePlatform: SkillPlatform;
  readonly frontMatterFields: ReadonlyMap<string, string>;
}

export type ConvertedSkill = SkillContents;

export interface SkillCopyRequest {
  readonly projectRoot: string;
  readonly sourcePlatform: SkillPlatform;
  readonly targetPlatform: SkillPlatform;
  readonly sourceSkillNames: readonly string[];
  readonly conflictPolicy: SkillConflictPolicy;
}

export interface SkillCopyItemResult {
  readonly sourceName: string;
  readonly targetName?: string;
  readonly targetPath?: string;
  readonly status: SkillCopyStatus;
  readonly issue?: string;
}

export interface SkillCopyResult {
  readonly items: readonly SkillCopyItemResult[];
}

/** Resolves a single destination conflict. `ask` is never a valid answer. */
export type SkillConflictResolver = (
  sourceName: string,
  targetPath: string,
) => Promise<SkillConflictPolicy> | SkillConflictPolicy;
