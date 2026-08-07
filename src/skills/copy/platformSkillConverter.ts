import { SKILL_PATHS } from '../generation/constants';
import { renderOpenAiAgent } from '../generation/skillGenerator';
import { SKILL_PLATFORMS, type SkillPlatform } from '../models/skill';
import { COPY_MESSAGES } from './constants';
import type { ConvertedSkill, PortableSkill } from './models';
import { parseSkillMarkdown, renderSkillMarkdown } from './skillMarkdown';

const AGENTS_DIRECTORY = 'agents';
const REWRITABLE_EXTENSION = '.md';

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

const skillRootReference = (platform: SkillPlatform, skillName: string): string =>
  `${SKILL_PLATFORMS[platform].projectDirectory}/${SKILL_PATHS.skillsDirectory}/${skillName}`;

/**
 * Rewrites only the SkillOps-generated skill-root reference, whose target
 * equivalent is unambiguous. User-authored prose is left untouched.
 */
const rewriteGeneratedPaths = (
  content: string,
  skill: PortableSkill,
  target: SkillPlatform,
  targetName: string,
): string =>
  content
    .split(skillRootReference(skill.sourcePlatform, skill.folderName))
    .join(skillRootReference(target, targetName));

const retainedDirectories = (
  skill: PortableSkill,
  target: SkillPlatform,
  files: ReadonlyMap<string, Uint8Array>,
): readonly string[] => {
  const keepAgents =
    target === 'codex' ||
    [...files.keys()].some((relativePath) => relativePath.startsWith(`${AGENTS_DIRECTORY}/`));
  return skill.directories.filter(
    (directory) =>
      keepAgents ||
      (directory !== AGENTS_DIRECTORY && !directory.startsWith(`${AGENTS_DIRECTORY}/`)),
  );
};

/**
 * Deterministically converts a portable skill into the target platform's
 * required layout. No network, LLM, or semantic interpretation is involved.
 */
export const convertSkill = (
  skill: PortableSkill,
  target: SkillPlatform,
  targetName: string,
): ConvertedSkill => {
  const sourceMarkdown = skill.files.get(SKILL_PATHS.skillFile);
  const frontMatter = sourceMarkdown ? parseSkillMarkdown(decode(sourceMarkdown)) : undefined;
  if (!frontMatter) throw new Error(COPY_MESSAGES.missingFrontMatter);

  const files = new Map(
    [...skill.files]
      .filter(([relativePath]) => relativePath !== SKILL_PATHS.openAiAgent)
      .map(([relativePath, bytes]) => [
        relativePath,
        relativePath.endsWith(REWRITABLE_EXTENSION)
          ? encode(rewriteGeneratedPaths(decode(bytes), skill, target, targetName))
          : bytes,
      ]),
  );

  files.set(
    SKILL_PATHS.skillFile,
    encode(
      rewriteGeneratedPaths(
        renderSkillMarkdown(frontMatter, targetName),
        skill,
        target,
        targetName,
      ),
    ),
  );

  if (target === 'codex') {
    files.set(
      SKILL_PATHS.openAiAgent,
      encode(renderOpenAiAgent({ name: targetName, description: frontMatter.description })),
    );
  }

  return {
    files,
    directories: retainedDirectories(skill, target, files),
    executableFiles: new Set(
      [...skill.executableFiles].filter((relativePath) => files.has(relativePath)),
    ),
  };
};
