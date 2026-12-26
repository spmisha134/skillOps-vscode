import type { SkillPlatform } from '../models/skill';

export type SkillValidationSeverity = 'error' | 'warning';

export interface SkillValidationIssue {
  readonly severity: SkillValidationSeverity;
  readonly message: string;
  /** Absolute file or folder the issue is about. */
  readonly filePath?: string;
}

export interface SkillValidationContext {
  readonly projectRoot: string;
  readonly skillDirectory: string;
  readonly platform: SkillPlatform;
}

/** The files a rule reads, loaded once per skill. */
export interface SkillFiles {
  readonly skillMd?: string;
  readonly openAiYaml?: FileState;
  readonly references: Readonly<Record<string, FileState>>;
}

export type FileState =
  | { readonly kind: 'missing' }
  | { readonly kind: 'notFile' }
  | { readonly kind: 'file'; readonly content: string };

export interface SkillValidationResult {
  readonly skillName: string;
  readonly skillDirectory: string;
  readonly issues: readonly SkillValidationIssue[];
}

export const hasErrors = (issues: readonly SkillValidationIssue[]): boolean =>
  issues.some((issue) => issue.severity === 'error');
