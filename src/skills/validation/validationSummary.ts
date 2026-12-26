import path from 'node:path';
import { SKILL_PLATFORMS, type SkillPlatform } from '../models/skill';
import type { SkillValidationResult, SkillValidationSeverity } from './models';

export interface ValidationSummary {
  readonly severity: 'error' | 'warning' | 'info';
  readonly message: string;
  /** One line per issue, prefixed with the skill when several were validated. */
  readonly detail?: string;
}

const lines = (
  results: readonly SkillValidationResult[],
  severity: SkillValidationSeverity,
): string =>
  results
    .flatMap((result) =>
      result.issues
        .filter((issue) => issue.severity === severity)
        .map((issue) =>
          results.length > 1 ? `- ${result.skillName}: ${issue.message}` : `- ${issue.message}`,
        ),
    )
    .join('\n');

/** Wording matches the IntelliJ plugin's validation result dialogs. */
export const summarizeValidation = (
  platform: SkillPlatform,
  results: readonly SkillValidationResult[],
  afterCreate = false,
): ValidationSummary => {
  const name = SKILL_PLATFORMS[platform].displayName;
  const issues = results.flatMap((result) => result.issues);
  if (issues.some((issue) => issue.severity === 'error')) {
    return {
      severity: 'error',
      message: afterCreate
        ? `${name} skill created but validation found errors:`
        : `${name} skill validation found errors:`,
      detail: lines(results, 'error'),
    };
  }
  if (issues.length) {
    return {
      severity: 'warning',
      message: afterCreate
        ? `${name} skill created with warnings:`
        : `${name} skill validation found warnings:`,
      detail: lines(results, 'warning'),
    };
  }
  return {
    severity: 'info',
    message: afterCreate
      ? `${name} skill created successfully.`
      : `${name} skill validation passed.`,
  };
};

export const noSkillsMessage = (
  platform: SkillPlatform,
  skillsRoot: string,
  projectRoot: string,
) => {
  const name = SKILL_PLATFORMS[platform].displayName;
  const shown = path.relative(projectRoot, skillsRoot).split(path.sep).join('/');
  return `No ${name} skills found under ${shown}/. Create one with SkillOps → ${name} → Skills → Create Skill.`;
};
