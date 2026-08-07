import type { SkillConflictPolicy } from '../../skills/copy/models';
import type { SkillPlatform } from '../../skills/models/skill';

export const scope = 'copySkills' as const;

export interface PlatformViewModel {
  readonly id: SkillPlatform;
  readonly displayName: string;
  /** Project-relative skills root, for example `.claude/skills`. */
  readonly skillsDirectory: string;
}

export interface SkillViewModel {
  readonly folderName: string;
  readonly displayName?: string;
  readonly isValid: boolean;
  readonly issue?: string;
}

export interface CopyRequestViewModel {
  readonly sourcePlatform: SkillPlatform;
  readonly targetPlatform: SkillPlatform;
  readonly skillNames: readonly string[];
  readonly conflictPolicy: SkillConflictPolicy;
}

/** Answer to a single `ask` conflict; `cancel` skips every remaining conflict. */
export interface ConflictAnswer {
  readonly policy: Exclude<SkillConflictPolicy, 'ask'> | 'cancel';
}

export const COPY_SKILLS_MESSAGE = {
  ready: `${scope}/ready`,
  initialize: `${scope}/initialize`,
  loadSkills: `${scope}/loadSkills`,
  skills: `${scope}/skills`,
  submit: `${scope}/submit`,
  busy: `${scope}/busy`,
  conflict: `${scope}/conflict`,
  resolveConflict: `${scope}/resolveConflict`,
  result: `${scope}/result`,
  error: `${scope}/error`,
} as const;

export type CopySkillsWebviewMessage =
  | { readonly type: typeof COPY_SKILLS_MESSAGE.ready }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.loadSkills; readonly platform: SkillPlatform }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.submit; readonly value: CopyRequestViewModel }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.resolveConflict; readonly value: ConflictAnswer };

export type CopySkillsExtensionMessage =
  | {
      readonly type: typeof COPY_SKILLS_MESSAGE.initialize;
      readonly workspaceName: string;
      readonly platforms: readonly PlatformViewModel[];
    }
  | {
      readonly type: typeof COPY_SKILLS_MESSAGE.skills;
      readonly platform: SkillPlatform;
      readonly skills: readonly SkillViewModel[];
      readonly emptyMessage?: string;
    }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.busy; readonly message: string }
  | {
      readonly type: typeof COPY_SKILLS_MESSAGE.conflict;
      readonly sourceName: string;
      readonly targetPath: string;
    }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.result }
  | { readonly type: typeof COPY_SKILLS_MESSAGE.error; readonly message: string };
