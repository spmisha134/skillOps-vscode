import type { SkillDefinition, SkillPlatform } from '../../skills/models/skill';

export const SKILL_CREATION_MESSAGE = {
  ready: 'skillCreation/ready',
  initialize: 'skillCreation/initialize',
  submit: 'skillCreation/submit',
  submitting: 'skillCreation/submitting',
  error: 'skillCreation/error',
  created: 'skillCreation/created',
} as const;

export type SkillCreationWebviewMessage =
  | { readonly type: typeof SKILL_CREATION_MESSAGE.ready }
  | { readonly type: typeof SKILL_CREATION_MESSAGE.submit; readonly value: SkillDefinition };

export type SkillCreationExtensionMessage =
  | {
      readonly type: typeof SKILL_CREATION_MESSAGE.initialize;
      readonly platform: SkillPlatform;
      readonly platformName: string;
      readonly workspaceName: string;
    }
  | { readonly type: typeof SKILL_CREATION_MESSAGE.submitting }
  | { readonly type: typeof SKILL_CREATION_MESSAGE.error; readonly message: string }
  | { readonly type: typeof SKILL_CREATION_MESSAGE.created; readonly message: string };
