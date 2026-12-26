import type { ResumeSessionPlatform } from '../webviews/resumeSession/protocol';
import {
  type ClaudePermissionMode,
  type CodexPermissionMode,
  type PermissionOption,
  claudeNewSessionPermissionOptions,
  codexNewSessionPermissionOptions,
} from './permissions';
import { claudeNewSessionCommand, codexNewSessionCommand } from './resumeCommands';

/** The model step's first choice: launch without `--model`. */
export const NO_MODEL_OVERRIDE = 'No model override';

export const newSessionPermissionOptions = (
  platform: ResumeSessionPlatform,
): readonly PermissionOption<string>[] =>
  platform === 'codex' ? codexNewSessionPermissionOptions : claudeNewSessionPermissionOptions;

/** The exact command a new session runs, shown before it is launched. */
export const newSessionCommand = (
  platform: ResumeSessionPlatform,
  modelName: string | undefined,
  mode: string,
): string =>
  platform === 'codex'
    ? codexNewSessionCommand(modelName, mode as CodexPermissionMode)
    : claudeNewSessionCommand(modelName, mode as ClaudePermissionMode);
