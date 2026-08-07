import { SKILL_PATHS } from '../generation/constants';
import { SKILL_PLATFORMS, type SkillPlatform } from '../models/skill';
import { COPY_MESSAGES } from './constants';
import type { ConvertedSkill } from './models';
import { parseSkillMarkdown } from './skillMarkdown';

const decode = (bytes: Uint8Array | undefined): string | undefined =>
  bytes === undefined ? undefined : new TextDecoder().decode(bytes);

const skillFileIssues = (skill: ConvertedSkill, expectedName: string): readonly string[] => {
  const frontMatter = parseSkillMarkdown(decode(skill.files.get(SKILL_PATHS.skillFile)) ?? '');
  if (!frontMatter) return [COPY_MESSAGES.missingFrontMatter];
  return [
    ...(frontMatter.name === expectedName ? [] : [COPY_MESSAGES.wrongName(expectedName)]),
    ...(frontMatter.description.trim() ? [] : [COPY_MESSAGES.missingDescription]),
  ];
};

const openAiAgentIssues = (
  skill: ConvertedSkill,
  platform: SkillPlatform,
  expectedName: string,
): readonly string[] => {
  const yaml = decode(skill.files.get(SKILL_PATHS.openAiAgent));
  if (platform !== 'codex') {
    return yaml === undefined
      ? []
      : [COPY_MESSAGES.residualOpenAiAgent(SKILL_PLATFORMS[platform].displayName)];
  }
  if (yaml === undefined) return [COPY_MESSAGES.missingOpenAiAgent];
  return yaml.includes('interface:') && yaml.includes(`$${expectedName}`)
    ? []
    : [COPY_MESSAGES.invalidOpenAiAgent(expectedName)];
};

/**
 * Target validation for a staged skill. A non-empty result blocks writing that
 * skill, so it is never reported as copied.
 */
export const validateConvertedSkill = (
  skill: ConvertedSkill,
  platform: SkillPlatform,
  expectedName: string,
): readonly string[] => [
  ...skillFileIssues(skill, expectedName),
  ...openAiAgentIssues(skill, platform, expectedName),
];
