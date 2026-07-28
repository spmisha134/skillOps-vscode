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

export function parseJsonl(content: string): ParseResult {
  const events: RawEvent[] = [];
  const warnings: string[] = [];
  content.split(/\r?\n/).forEach((rawText, index) => {
    if (!rawText.trim()) return;
    const lineNumber = index + 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'invalid JSON';
      const message = `Line ${lineNumber}: malformed JSON (${detail})`;
      warnings.push(message);
      events.push({ lineNumber, rawText, parseError: message });
      return;
    }
    const payload = objectValue(parsed);
    if (!payload) {
      const message = `Line ${lineNumber}: JSONL event is not an object`;
      warnings.push(message);
      events.push({ lineNumber, rawText, parseError: message });
      return;
    }
    const nestedEvent = objectValue(payload.event);
    const nestedMessage = objectValue(payload.message);
    events.push({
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
    });
  });
  return { events, warnings };
}

export function asObject(value: unknown): Record<string, unknown> | undefined {
  return objectValue(value);
}

export function asString(value: unknown): string | undefined {
  return stringValue(value);
}

export function asNumber(value: unknown): number | undefined {
  return numberValue(value);
}
