import path from 'node:path';
import type { RawEvent } from '../insights/models/codexEvent';
import { asObject, asString } from '../insights/parser/jsonlParser';
import type { SessionResumeTarget } from './models';
import { isValidClaudeSessionId } from './resumeCommands';

const firstPayloadString = (events: readonly RawEvent[], key: string): string | undefined =>
  events.map(({ payload }) => asString(payload?.[key])).find((value) => value !== undefined);

/** The last model an assistant reply recorded. */
const recordedModel = (events: readonly RawEvent[]): string | undefined =>
  [...events]
    .reverse()
    .map(({ payload }) =>
      payload?.type === 'assistant' ? asString(asObject(payload.message)?.model) : undefined,
    )
    .find((model) => model !== undefined);

/**
 * `claude --resume` looks a session up by its transcript file name. A transcript can start
 * with messages copied from another session (a fork, for one) that keep that session's ID;
 * Claude does not record which, so it is reported as a continuation, not as a fork.
 */
export const claudeResumeTarget = (
  events: readonly RawEvent[],
  fileName: string,
): SessionResumeTarget | undefined => {
  const fileId = path.basename(fileName, '.jsonl');
  const validFileId = isValidClaudeSessionId(fileId) ? fileId : undefined;
  const recorded = firstPayloadString(events, 'sessionId');
  const validRecorded = recorded && isValidClaudeSessionId(recorded) ? recorded : undefined;
  const sessionId = validFileId ?? validRecorded;
  if (!sessionId) return undefined;
  const continuedFrom =
    validFileId && validRecorded && validRecorded.toLowerCase() !== validFileId.toLowerCase()
      ? validRecorded
      : undefined;
  return {
    sessionId,
    workingDirectory: firstPayloadString(events, 'cwd'),
    modelName: recordedModel(events),
    continuedFromSessionId: continuedFrom,
  };
};
