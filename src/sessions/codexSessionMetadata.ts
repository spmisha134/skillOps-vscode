import path from 'node:path';
import type { RawEvent } from '../insights/models/codexEvent';
import { asObject, asString } from '../insights/parser/jsonlParser';
import { SESSION_EVENTS, SESSION_LIMITS, SESSION_PATTERNS } from './constants';
import type { CodexSessionMetadata } from './models';

/** Collapses whitespace and truncates a prompt for list and detail display. */
export const summarizePrompt = (value: string): string | undefined => {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized) return undefined;
  return normalized.length <= SESSION_LIMITS.maxPromptLength
    ? normalized
    : `${normalized.slice(0, SESSION_LIMITS.maxPromptLength - 1)}…`;
};

const explicitUserMessage = (event: RawEvent): string | undefined => {
  const payload = asObject(event.payload?.payload);
  if (payload?.type !== SESSION_EVENTS.userMessage) return undefined;
  return asString(payload.message)?.trim() || undefined;
};

const responseItemText = (event: RawEvent): string | undefined => {
  const payload = asObject(event.payload?.payload);
  if (
    event.type !== SESSION_EVENTS.responseItem ||
    payload?.type !== SESSION_EVENTS.message ||
    payload.role !== SESSION_EVENTS.userRole ||
    !Array.isArray(payload.content)
  ) {
    return undefined;
  }
  return (
    payload.content
      .map(asObject)
      .map((block) => asString(block?.text) ?? asString(block?.input_text))
      .filter((text): text is string => text !== undefined)
      .join(' ') || undefined
  );
};

/** The explicit user prompt wins over injected AGENTS.md or instruction content. */
const initialPrompt = (events: readonly RawEvent[]): string | undefined => {
  const explicit = events.map(explicitUserMessage).find((text) => text !== undefined);
  const fallback = events.map(responseItemText).find((text) => text !== undefined);
  const chosen = explicit ?? fallback;
  return chosen === undefined ? undefined : summarizePrompt(chosen);
};

/**
 * Reads the resumable identity of a Codex session, falling back to the session
 * ID recorded in the transcript file name.
 */
export const extractCodexSessionMetadata = (
  events: readonly RawEvent[],
  fileName: string,
): CodexSessionMetadata | undefined => {
  const meta = asObject(
    events.find((event) => event.type === SESSION_EVENTS.sessionMeta)?.payload?.payload,
  );
  const recordedId = asString(meta?.id);
  const sessionId =
    (recordedId && SESSION_PATTERNS.uuid.test(recordedId) ? recordedId : undefined) ??
    SESSION_PATTERNS.fileSessionId.exec(fileName)?.[1];
  if (!sessionId) return undefined;

  const cwd = asString(meta?.cwd);
  return {
    sessionId,
    workingDirectory: cwd ? path.resolve(cwd) : undefined,
    initialPrompt: initialPrompt(events),
  };
};
