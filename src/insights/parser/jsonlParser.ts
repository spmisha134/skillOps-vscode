import { createReadStream } from 'node:fs';
import type { ParseResult, RawEvent } from '../models/codexEvent';

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function objectValue(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Parses one JSONL line; blank lines give undefined. Malformed lines become warnings. */
const parseLine = (
  rawText: string,
  lineNumber: number,
): { event: RawEvent; warning?: string } | undefined => {
  if (!rawText.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'invalid JSON';
    const message = `Line ${lineNumber}: malformed JSON (${detail})`;
    return { event: { lineNumber, rawText, parseError: message }, warning: message };
  }
  const payload = objectValue(parsed);
  if (!payload) {
    const message = `Line ${lineNumber}: JSONL event is not an object`;
    return { event: { lineNumber, rawText, parseError: message }, warning: message };
  }
  const nestedEvent = objectValue(payload.event);
  const nestedMessage = objectValue(payload.message);
  return {
    event: {
      lineNumber,
      rawText,
      payload,
      timestamp: stringValue(payload.timestamp),
      type:
        stringValue(payload.type) ??
        stringValue(payload.event) ??
        stringValue(nestedEvent?.type) ??
        stringValue(nestedMessage?.type) ??
        stringValue(payload.message),
    },
  };
};

/** Thrown when a scan is cancelled, so callers can tell it from a read failure. */
export class InsightsCancelledError extends Error {
  constructor() {
    super('Run Insights scan was cancelled.');
    this.name = 'InsightsCancelledError';
  }
}

export const throwIfCancelled = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw new InsightsCancelledError();
};

/**
 * Splits a text stream into JSONL records on `\n` only (a trailing `\r` is dropped).
 * `node:readline` is not used: in VS Code's extension host it also breaks lines at
 * U+2028/U+2029, which JSON allows unescaped inside strings, and that split valid
 * Codex records into two malformed halves.
 */
export async function* jsonlRecords(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let pending = '';
  for await (const chunk of chunks) {
    pending += chunk;
    let start = 0;
    for (
      let newline = pending.indexOf('\n');
      newline !== -1;
      newline = pending.indexOf('\n', start)
    ) {
      const line = pending.slice(start, newline);
      yield line.endsWith('\r') ? line.slice(0, -1) : line;
      start = newline + 1;
    }
    pending = pending.slice(start);
  }
  if (pending) yield pending.endsWith('\r') ? pending.slice(0, -1) : pending;
}

/**
 * Streams a JSONL file record by record instead of loading it as one string, and stops
 * as soon as the scan is cancelled.
 */
export async function parseJsonlFile(filePath: string, signal?: AbortSignal): Promise<ParseResult> {
  throwIfCancelled(signal);
  const events: RawEvent[] = [];
  const warnings: string[] = [];
  const stream = createReadStream(filePath, { encoding: 'utf8' });
  let lineNumber = 0;
  try {
    for await (const rawText of jsonlRecords(stream)) {
      lineNumber += 1;
      if (signal?.aborted) break;
      const result = parseLine(rawText, lineNumber);
      if (result === undefined) continue;
      events.push(result.event);
      if (result.warning !== undefined) warnings.push(result.warning);
    }
  } finally {
    stream.destroy();
  }
  throwIfCancelled(signal);
  return { events, warnings };
}

export function parseJsonl(content: string): ParseResult {
  const events: RawEvent[] = [];
  const warnings: string[] = [];
  content.split(/\r?\n/).forEach((rawText, index) => {
    const result = parseLine(rawText, index + 1);
    if (result === undefined) return;
    events.push(result.event);
    if (result.warning !== undefined) warnings.push(result.warning);
  });
  return { events, warnings };
}

/** Latest parseable event timestamp, in epoch milliseconds. */
export const latestEventTimeMs = (events: readonly RawEvent[]): number | undefined =>
  events.reduce<number | undefined>((latest, event) => {
    const time = event.timestamp === undefined ? Number.NaN : Date.parse(event.timestamp);
    return Number.isFinite(time) && (latest === undefined || time > latest) ? time : latest;
  }, undefined);

export function asObject(value: unknown): Record<string, unknown> | undefined {
  return objectValue(value);
}

export function asString(value: unknown): string | undefined {
  return stringValue(value);
}

export function asNumber(value: unknown): number | undefined {
  return numberValue(value);
}
