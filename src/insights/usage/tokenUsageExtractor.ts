import { CODEX_EVENTS, TOKEN_SCHEMA } from '../constants';
import type { RawEvent } from '../models/codexEvent';
import type { TokenUsage } from '../models/tokenUsage';
import { asObject } from '../parser/jsonlParser';

type JsonObject = Record<string, unknown>;

const isDefined = <T>(value: T | undefined): value is T => value !== undefined;

const childObjects = (source: JsonObject, keys: readonly string[]): readonly JsonObject[] =>
  keys.map((key) => asObject(source[key])).filter(isDefined);

const collectObjectGraph = (
  frontier: readonly JsonObject[],
  keys: readonly string[],
  visited: ReadonlySet<JsonObject> = new Set(),
): readonly JsonObject[] => {
  if (!frontier.length) return [...visited];

  const nextVisited = new Set([...visited, ...frontier]);
  const nextFrontier = frontier
    .flatMap((candidate) => childObjects(candidate, keys))
    .filter((candidate) => !nextVisited.has(candidate));

  return collectObjectGraph(nextFrontier, keys, nextVisited);
};

const numberValue = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const findNumber = (
  candidates: readonly JsonObject[],
  keys: readonly string[],
): number | undefined =>
  candidates.flatMap((candidate) => keys.map((key) => numberValue(candidate[key]))).find(isDefined);

const findString = (
  candidates: readonly JsonObject[],
  keys: readonly string[],
): string | undefined =>
  candidates
    .flatMap((candidate) => keys.map((key) => candidate[key]))
    .find((value): value is string => typeof value === 'string');

const isTokenUsageEvent = (event: RawEvent): boolean => {
  const payload = event.payload;
  if (!payload) return false;
  const nestedPayload = asObject(payload.payload);
  return (
    event.type === CODEX_EVENTS.tokenCount ||
    nestedPayload?.type === CODEX_EVENTS.tokenCount ||
    TOKEN_SCHEMA.containers.some((key) => key in payload) ||
    (nestedPayload !== undefined && TOKEN_SCHEMA.containers.some((key) => key in nestedPayload))
  );
};

export const extractTokenUsage = (events: readonly RawEvent[]): TokenUsage | undefined => {
  const event = events.reduceRight<RawEvent | undefined>(
    (found, candidate) => found ?? (isTokenUsageEvent(candidate) ? candidate : undefined),
    undefined,
  );
  if (!event?.payload) return undefined;

  const roots = [event.payload, asObject(event.payload.payload)].filter(isDefined);
  const candidates = collectObjectGraph(roots, TOKEN_SCHEMA.containers);
  const inputTokens = findNumber(candidates, TOKEN_SCHEMA.input);
  const outputTokens = findNumber(candidates, TOKEN_SCHEMA.output);

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens: findNumber(candidates, TOKEN_SCHEMA.cachedInput),
    reasoningOutputTokens: findNumber(candidates, TOKEN_SCHEMA.reasoningOutput),
    totalTokens:
      findNumber(candidates, TOKEN_SCHEMA.total) ??
      (inputTokens !== undefined && outputTokens !== undefined
        ? inputTokens + outputTokens
        : undefined),
    rateLimitUsedPercent: findNumber(candidates, TOKEN_SCHEMA.rateLimitPercent),
    rateLimitResetAt: findString(candidates, TOKEN_SCHEMA.rateLimitReset),
    rawEvidence: {
      lineNumber: event.lineNumber,
      timestamp: event.timestamp,
      type: event.type,
      payload: event.payload,
      rawText: event.rawText,
    },
  };
};
