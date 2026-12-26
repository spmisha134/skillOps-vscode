import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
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
 * Streams a JSONL file line by line instead of loading it as one string, and stops
 * as soon as the scan is cancelled.
 */
export async function parseJsonlFile(filePath: string, signal?: AbortSignal): Promise<ParseResult> {
  throwIfCancelled(signal);
  const events: RawEvent[] = [];
  const warnings: string[] = [];
  const stream = createReadStream(filePath, { encoding: 'utf8' });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  let lineNumber = 0;
  try {
    for await (const rawText of lines) {
      lineNumber += 1;
      if (signal?.aborted) break;
      const result = parseLine(rawText, lineNumber);
      if (result === undefined) continue;
      events.push(result.event);
      if (result.warning !== undefined) warnings.push(result.warning);
    }
  } finally {
    lines.close();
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
