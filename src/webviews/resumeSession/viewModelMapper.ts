import path from 'node:path';
import { PLATFORM_NAMES } from '../../insights/platform';
import { SESSION_MESSAGES } from '../../sessions/constants';
import type { ClaudeSession, CodexSession, SessionResumeTarget } from '../../sessions/models';
import {
  type ClaudePermissionMode,
  type CodexPermissionMode,
  type PermissionOption,
  claudePermissionOptions,
  codexPermissionOptions,
  isClaudePermissionMode,
  isCodexPermissionMode,
} from '../../sessions/permissions';
import {
  claudeContinueCommand,
  claudeForkCommand,
  claudeNamedSessionCommand,
  claudeResumeCommand,
  claudeSessionPickerCommand,
  codexForkCommand,
  codexResumeCommand,
} from '../../sessions/resumeCommands';
import type {
  QuickActionViewModel,
  ResumeSessionPlatform,
  ResumeSessionViewModel,
  SessionChoices,
  SessionOperation,
  SessionRelationViewModel,
  SessionViewModel,
} from './protocol';

type ProviderSession = CodexSession | ClaudeSession;

const MAX_MODEL_LENGTH = 200;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

export const DEFAULT_CHOICES: SessionChoices = { modelName: '', permissionMode: 'restore' };

/**
 * Webview values are untrusted: keep a model name only when it is short and has no
 * control characters, and a permission mode only when the platform knows it.
 */
export const sanitizeChoices = (
  platform: ResumeSessionPlatform,
  choices: Partial<SessionChoices> | undefined,
): SessionChoices => {
  const modelName = typeof choices?.modelName === 'string' ? choices.modelName.trim() : '';
  const validModel =
    modelName.length <= MAX_MODEL_LENGTH && !CONTROL_CHARACTERS.test(modelName) ? modelName : '';
  const mode = choices?.permissionMode;
  const validMode =
    platform === 'codex' ? isCodexPermissionMode(mode) : isClaudePermissionMode(mode);
  return { modelName: validModel, permissionMode: validMode ? (mode as string) : 'restore' };
};

const updatedLabel = (lastModifiedMs: number): string =>
  new Date(lastModifiedMs).toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const modelOf = (choices: SessionChoices): string | undefined => choices.modelName || undefined;

/** The command a session row launches for the chosen model and access. */
export const sessionCommandFor = (
  platform: ResumeSessionPlatform,
  operation: SessionOperation,
  sessionId: string,
  targetProject: string,
  choices: SessionChoices,
): string => {
  const model = modelOf(choices);
  if (platform === 'codex') {
    const mode = choices.permissionMode as CodexPermissionMode;
    return operation === 'fork'
      ? codexForkCommand(sessionId, targetProject, model, mode)
      : codexResumeCommand(sessionId, model, mode);
  }
  const mode = choices.permissionMode as ClaudePermissionMode;
  return operation === 'fork'
    ? claudeForkCommand(sessionId, model, mode)
    : claudeResumeCommand(sessionId, model, mode);
};

export const quickActionsFor = (
  platform: ResumeSessionPlatform,
  operation: SessionOperation,
  choices: SessionChoices = DEFAULT_CHOICES,
): readonly QuickActionViewModel[] => {
  if (platform !== 'claude' || operation !== 'resume') return [];
  const model = modelOf(choices);
  const mode = choices.permissionMode as ClaudePermissionMode;
  return [
    {
      id: 'continue',
      label: 'Continue Most Recent',
      description: 'Resume the newest session in this working directory.',
      command: claudeContinueCommand(model, mode),
      requiresName: false,
    },
    {
      id: 'picker',
      label: 'Open Claude Session Picker',
      description: "Hand off to Claude's own interactive picker.",
      command: claudeSessionPickerCommand(model, mode),
      requiresName: false,
    },
    {
      id: 'named',
      label: 'Resume Named Session',
      description: 'Resume a session started with claude -n <name>.',
      command: claudeNamedSessionCommand('<name>', model, mode).replace("'<name>'", '<name>'),
      requiresName: true,
    },
  ];
};

/** The Claude command for a quick action, with a session name when one is needed. */
export const quickActionCommand = (
  action: QuickActionViewModel['id'],
  choices: SessionChoices,
  name?: string,
): string | undefined => {
  const model = modelOf(choices);
  const mode = choices.permissionMode as ClaudePermissionMode;
  switch (action) {
    case 'continue':
      return claudeContinueCommand(model, mode);
    case 'picker':
      return claudeSessionPickerCommand(model, mode);
    case 'named':
      return name?.trim() ? claudeNamedSessionCommand(name, model, mode) : undefined;
  }
};

export const relationFor = (target: SessionResumeTarget): SessionRelationViewModel | undefined => {
  if (target.forkedFromSessionId) {
    return {
      kind: 'fork',
      label: `Fork of ${target.forkedFromSessionId.slice(0, 8)}`,
      sessionId: target.forkedFromSessionId,
    };
  }
  if (target.continuedFromSessionId) {
    return {
      kind: 'continued',
      label: `Continued from ${target.continuedFromSessionId.slice(0, 8)}`,
      sessionId: target.continuedFromSessionId,
    };
  }
  return undefined;
};

const toSessionViewModel = (
  platform: ResumeSessionPlatform,
  operation: SessionOperation,
  session: ProviderSession,
  projectRoot: string,
  choices: SessionChoices,
): SessionViewModel => {
  const tokens = 'totalTokens' in session ? session.totalTokens : undefined;
  const workingDirectory = session.resumeTarget.workingDirectory ?? projectRoot;
  return {
    sessionId: session.resumeTarget.sessionId,
    shortId: session.resumeTarget.sessionId.slice(0, 8),
    task: session.initialPrompt ?? SESSION_MESSAGES.noTaskSummary,
    updated: updatedLabel(session.lastModifiedMs),
    skills: session.skillNames,
    tokens: tokens === undefined ? undefined : `${tokens.toLocaleString()} tokens`,
    workingDirectory,
    projectName: path.basename(workingDirectory) || workingDirectory,
    modelName: session.resumeTarget.modelName,
    relation: relationFor(session.resumeTarget),
    command: sessionCommandFor(
      platform,
      operation,
      session.resumeTarget.sessionId,
      projectRoot,
      choices,
    ),
  };
};

const permissionOptionsFor = (
  platform: ResumeSessionPlatform,
): readonly PermissionOption<string>[] =>
  platform === 'codex' ? codexPermissionOptions : claudePermissionOptions;

const MALFORMED_LINE = /^Line \d+: (malformed JSON|JSONL event is not an object)/;

/**
 * Collapses per-line parse warnings into one short notice. They usually come from a
 * session that was still being written, which is normal and needs no action.
 */
export const summarizeWarnings = (warnings: readonly string[]): readonly string[] => {
  const skipped = warnings.filter((warning) => MALFORMED_LINE.test(warning)).length;
  const others = warnings.filter((warning) => !MALFORMED_LINE.test(warning));
  return skipped
    ? [`Skipped ${skipped} unreadable line(s); a session may still have been writing.`, ...others]
    : others;
};

export interface ResumeSessionInput {
  readonly platform: ResumeSessionPlatform;
  readonly operation: SessionOperation;
  readonly workspaceName: string;
  readonly projectRoot: string;
  readonly sessions: readonly ProviderSession[];
  readonly warnings: readonly string[];
  readonly baseModels: readonly string[];
  readonly choices: SessionChoices;
}

/** Newest session first, so the panel matches the previous picker ordering. */
export const toResumeSessionViewModel = (input: ResumeSessionInput): ResumeSessionViewModel => {
  const { platform, operation, projectRoot, choices } = input;
  const ordered = [...input.sessions].sort(
    (left, right) => right.lastModifiedMs - left.lastModifiedMs,
  );
  const observedModels = ordered
    .map((session) => session.resumeTarget.modelName)
    .filter((model): model is string => model !== undefined);
  return {
    platform,
    operation,
    platformName: PLATFORM_NAMES[platform],
    workspaceName: input.workspaceName,
    targetProject: path.resolve(projectRoot),
    sessions: ordered.map((session) =>
      toSessionViewModel(platform, operation, session, projectRoot, choices),
    ),
    quickActions: quickActionsFor(platform, operation, choices),
    modelSuggestions: [...new Set([...input.baseModels, ...observedModels])],
    permissionOptions: permissionOptionsFor(platform),
    choices,
    warnings: summarizeWarnings(input.warnings),
    emptyMessage: ordered.length
      ? undefined
      : operation === 'fork'
        ? SESSION_MESSAGES.noForkableSessions(PLATFORM_NAMES[platform])
        : SESSION_MESSAGES.noSessions(PLATFORM_NAMES[platform]),
  };
};
