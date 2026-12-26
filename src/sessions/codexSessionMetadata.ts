import path from 'node:path';
import type { RawEvent } from '../insights/models/codexEvent';
import { asObject, asString } from '../insights/parser/jsonlParser';
import { codexPrompts } from './codexPromptSummary';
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

const MODEL_KEYS = ['model', 'model_name', 'modelName'] as const;

const findModelDeep = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    return value.map(findModelDeep).find((found) => found !== undefined);
  }
  const object = asObject(value);
  if (!object) return undefined;
  const direct = MODEL_KEYS.map((key) => asString(object[key])).find(Boolean);
  return (
    direct ??
    Object.values(object)
      .map(findModelDeep)
      .find((found) => found !== undefined)
  );
};

/** The last model recorded in the session, if any. */
const recordedModel = (events: readonly RawEvent[]): string | undefined =>
  [...events]
    .reverse()
    .map((event) => findModelDeep(event.payload))
    .find((model) => model !== undefined);

/**
 * A rollout's own `session_meta` comes first. A forked rollout repeats its parent's
 * `session_meta` and history after it, so later ones must never decide its identity.
 */
export const ownSessionMeta = (events: readonly RawEvent[]): Record<string, unknown> | undefined =>
  asObject(events.find((event) => event.type === SESSION_EVENTS.sessionMeta)?.payload?.payload);

const uuidOrUndefined = (value: string | undefined): string | undefined =>
  value && SESSION_PATTERNS.uuid.test(value) ? value : undefined;

/**
 * Reads the resumable identity of a Codex session, falling back to the session
 * ID recorded in the transcript file name.
 */
export const extractCodexSessionMetadata = (
  events: readonly RawEvent[],
  fileName: string,
): CodexSessionMetadata | undefined => {
  const meta = ownSessionMeta(events);
  const sessionId =
    uuidOrUndefined(asString(meta?.id)) ?? SESSION_PATTERNS.fileSessionId.exec(fileName)?.[1];
  if (!sessionId) return undefined;

  const cwd = asString(meta?.cwd);
  const prompts = codexPrompts(events);
  const latest = prompts.at(-1);
  return {
    sessionId,
    workingDirectory: cwd ? path.resolve(cwd) : undefined,
    initialPrompt: latest === undefined ? undefined : summarizePrompt(latest),
    userPrompts: prompts,
    modelName: recordedModel(events),
    forkedFromSessionId: uuidOrUndefined(asString(meta?.forked_from_id)),
    isSubagent: asObject(meta?.source)?.subagent !== undefined,
  };
};
