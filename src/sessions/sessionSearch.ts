import type { ClaudeSession, CodexSession } from './models';

/** Searchable fields: task, skill, session ID, and working directory. */
const searchableFields = (session: CodexSession | ClaudeSession): readonly string[] =>
  [
    session.resumeTarget.sessionId,
    session.resumeTarget.workingDirectory,
    session.initialPrompt,
    session.skillNames.join(' '),
  ].filter((value): value is string => value !== undefined && value.length > 0);

export const matchesSessionQuery = (
  session: CodexSession | ClaudeSession,
  query: string,
): boolean => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return searchableFields(session).some((value) => value.toLowerCase().includes(normalized));
};

export const filterSessions = <TSession extends CodexSession | ClaudeSession>(
  sessions: readonly TSession[],
  query: string,
): readonly TSession[] => sessions.filter((session) => matchesSessionQuery(session, query));
