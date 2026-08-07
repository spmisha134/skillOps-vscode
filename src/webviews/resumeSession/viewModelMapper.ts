import { PLATFORM_NAMES } from '../../insights/platform';
import { SESSION_MESSAGES } from '../../sessions/constants';
import type { ClaudeSession, CodexSession } from '../../sessions/models';
import {
  claudeContinueCommand,
  claudeResumeCommand,
  claudeSessionPickerCommand,
  codexResumeCommand,
} from '../../sessions/resumeCommands';
import type {
  QuickActionViewModel,
  ResumeSessionPlatform,
  ResumeSessionViewModel,
  SessionViewModel,
} from './protocol';

type ProviderSession = CodexSession | ClaudeSession;

const updatedLabel = (lastModifiedMs: number): string =>
  new Date(lastModifiedMs).toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

export const resumeCommandFor = (platform: ResumeSessionPlatform, sessionId: string): string =>
  platform === 'codex' ? codexResumeCommand(sessionId) : claudeResumeCommand(sessionId);

const CLAUDE_QUICK_ACTIONS: readonly QuickActionViewModel[] = [
  {
    id: 'continue',
    label: 'Continue Most Recent',
    description: 'Resume the newest session in this working directory.',
    command: claudeContinueCommand(),
    requiresName: false,
  },
  {
    id: 'picker',
    label: 'Open Claude Session Picker',
    description: "Hand off to Claude's own interactive picker.",
    command: claudeSessionPickerCommand(),
    requiresName: false,
  },
  {
    id: 'named',
    label: 'Resume Named Session',
    description: 'Resume a session started with a name.',
    command: 'claude -n <name>',
    requiresName: true,
  },
];

export const quickActionsFor = (
  platform: ResumeSessionPlatform,
): readonly QuickActionViewModel[] => (platform === 'claude' ? CLAUDE_QUICK_ACTIONS : []);

const toSessionViewModel = (
  platform: ResumeSessionPlatform,
  session: ProviderSession,
  projectRoot: string,
): SessionViewModel => {
  const tokens = 'totalTokens' in session ? session.totalTokens : undefined;
  return {
    sessionId: session.resumeTarget.sessionId,
    shortId: session.resumeTarget.sessionId.slice(0, 8),
    task: session.initialPrompt ?? SESSION_MESSAGES.noTaskSummary,
    updated: updatedLabel(session.lastModifiedMs),
    skills: session.skillNames,
    tokens: tokens === undefined ? undefined : `${tokens.toLocaleString()} tokens`,
    workingDirectory: session.resumeTarget.workingDirectory ?? projectRoot,
    resumeCommand: resumeCommandFor(platform, session.resumeTarget.sessionId),
  };
};

/** Newest session first, so the panel matches the previous picker ordering. */
export const toResumeSessionViewModel = (
  platform: ResumeSessionPlatform,
  workspaceName: string,
  projectRoot: string,
  sessions: readonly ProviderSession[],
  warnings: readonly string[],
): ResumeSessionViewModel => {
  const ordered = [...sessions].sort((left, right) => right.lastModifiedMs - left.lastModifiedMs);
  return {
    platform,
    platformName: PLATFORM_NAMES[platform],
    workspaceName,
    sessions: ordered.map((session) => toSessionViewModel(platform, session, projectRoot)),
    quickActions: quickActionsFor(platform),
    warnings,
    emptyMessage: ordered.length
      ? undefined
      : SESSION_MESSAGES.noSessions(PLATFORM_NAMES[platform]),
  };
};
