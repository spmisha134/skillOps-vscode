import { CODEX_EVENTS, TOKEN_SCHEMA } from '../constants';
import type { RawEvent } from '../models/codexEvent';
import type { RateLimitWindow, TokenUsage, UsageCredits } from '../models/tokenUsage';
import { asNumber, asObject } from '../parser/jsonlParser';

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

const findNumber = (
  candidates: readonly JsonObject[],
  keys: readonly string[],
): number | undefined =>
  candidates.flatMap((candidate) => keys.map((key) => asNumber(candidate[key]))).find(isDefined);

const findString = (
  candidates: readonly JsonObject[],
  keys: readonly string[],
): string | undefined =>
  candidates
    .flatMap((candidate) => keys.map((key) => candidate[key]))
    .find((value): value is string => typeof value === 'string');

const children = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : (Object.values(asObject(value) ?? {}) as unknown[]);

/** Depth-first search for the first value under one of `names`. */
const findValueDeep = (root: unknown, names: readonly string[]): unknown => {
  const object = asObject(root);
  if (object) {
    for (const [key, value] of Object.entries(object)) {
      if (names.includes(key)) return value;
      const nested = findValueDeep(value, names);
      if (nested !== undefined) return nested;
    }
    return undefined;
  }
  for (const child of Array.isArray(root) ? root : []) {
    const nested = findValueDeep(child, names);
    if (nested !== undefined) return nested;
  }
  return undefined;
};

/** Depth-first search for the first object under one of `names`. */
const findNamedObject = (root: unknown, names: readonly string[]): JsonObject | undefined => {
  const object = asObject(root);
  if (object) {
    for (const [key, value] of Object.entries(object)) {
      const named = names.includes(key) ? asObject(value) : undefined;
      if (named) return named;
      const nested = findNamedObject(value, names);
      if (nested) return nested;
    }
    return undefined;
  }
  return children(root)
    .map((child) => findNamedObject(child, names))
    .find(isDefined);
};

const stringAt = (object: JsonObject | undefined, ...keys: string[]): string | undefined =>
  keys.map((key) => object?.[key]).find((value): value is string => typeof value === 'string');

const booleanAt = (object: JsonObject | undefined, ...keys: string[]): boolean | undefined =>
  keys.map((key) => object?.[key]).find((value): value is boolean => typeof value === 'boolean');

const numberAt = (object: JsonObject | undefined, ...keys: string[]): number | undefined =>
  keys.map((key) => asNumber(object?.[key])).find(isDefined);

const rateLimitWindow = (value: unknown): RateLimitWindow | undefined => {
  const object = asObject(value);
  const window = {
    usedPercent: numberAt(object, 'used_percent', 'usedPercent'),
    windowMinutes: numberAt(object, 'window_minutes', 'windowMinutes'),
    resetsAtEpochSeconds: numberAt(object, 'resets_at', 'resetsAt'),
  };
  return Object.values(window).some(isDefined) ? window : undefined;
};

const usageCredits = (value: unknown): UsageCredits | undefined => {
  const object = asObject(value);
  const balance = object?.balance;
  const credits = {
    hasCredits: booleanAt(object, 'has_credits', 'hasCredits'),
    unlimited: booleanAt(object, 'unlimited'),
    balance:
      typeof balance === 'string' || typeof balance === 'number' ? String(balance) : undefined,
  };
  return Object.values(credits).some(isDefined) ? credits : undefined;
};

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

/**
 * Reads the latest Codex token event: cumulative session usage (`total_token_usage`),
 * the latest context snapshot (`last_token_usage`), and rate limits and credits.
 */
export const extractTokenUsage = (events: readonly RawEvent[]): TokenUsage | undefined => {
  const event = events.reduceRight<RawEvent | undefined>(
    (found, candidate) => found ?? (isTokenUsageEvent(candidate) ? candidate : undefined),
    undefined,
  );
  if (!event?.payload) return undefined;

  const payload = event.payload;
  const roots = [payload, asObject(payload.payload)].filter(isDefined);
  const graph = collectObjectGraph(roots, TOKEN_SCHEMA.containers);
  const candidates = [
    ...graph,
    ...graph.flatMap((candidate) => childObjects(candidate, TOKEN_SCHEMA.rateLimitContainers)),
  ].filter((candidate, index, all) => all.indexOf(candidate) === index);
  const cumulative = findNamedObject(payload, TOKEN_SCHEMA.cumulative);
  const lastTurn = findNamedObject(payload, TOKEN_SCHEMA.lastTurn);
  const fromCumulative = (keys: readonly string[]) =>
    (cumulative ? findNumber([cumulative], keys) : undefined) ?? findNumber(candidates, keys);
  const fromLastTurn = (keys: readonly string[]) =>
    lastTurn ? findNumber([lastTurn], keys) : undefined;

  const inputTokens = fromCumulative(TOKEN_SCHEMA.input);
  const outputTokens = fromCumulative(TOKEN_SCHEMA.output);
  const rateLimits = findNamedObject(payload, TOKEN_SCHEMA.rateLimitContainers);
  const primaryRateLimit = rateLimitWindow(rateLimits?.primary);
  const model = findValueDeep(payload, TOKEN_SCHEMA.model);
  const duration = asNumber(findValueDeep(payload, TOKEN_SCHEMA.duration));
  const turns = asNumber(findValueDeep(payload, TOKEN_SCHEMA.turns));

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens: fromCumulative(TOKEN_SCHEMA.cachedInput),
    reasoningOutputTokens: fromCumulative(TOKEN_SCHEMA.reasoningOutput),
    totalTokens:
      fromCumulative(TOKEN_SCHEMA.total) ??
      (inputTokens !== undefined && outputTokens !== undefined
        ? inputTokens + outputTokens
        : undefined),
    cacheCreationInputTokens: findNumber(candidates, TOKEN_SCHEMA.cacheCreationInput),
    lastTurnInputTokens: fromLastTurn(TOKEN_SCHEMA.input),
    lastTurnOutputTokens: fromLastTurn(TOKEN_SCHEMA.output),
    lastTurnCachedInputTokens: fromLastTurn(TOKEN_SCHEMA.cachedInput),
    lastTurnCacheCreationInputTokens: fromLastTurn(TOKEN_SCHEMA.cacheCreationInput),
    lastTurnReasoningOutputTokens: fromLastTurn(TOKEN_SCHEMA.reasoningOutput),
    lastTurnTotalTokens: fromLastTurn(TOKEN_SCHEMA.total),
    contextWindowTokens: findNumber(candidates, TOKEN_SCHEMA.contextWindow),
    modelName: typeof model === 'string' ? model : undefined,
    durationMs: duration,
    turnCount: turns,
    rateLimitUsedPercent:
      primaryRateLimit?.usedPercent ?? findNumber(candidates, TOKEN_SCHEMA.rateLimitPercent),
    rateLimitResetAt: findString(candidates, TOKEN_SCHEMA.rateLimitReset),
    rateLimitRemainingTokens: findNumber(candidates, TOKEN_SCHEMA.rateLimitRemaining),
    rateLimitLimitTokens: findNumber(candidates, TOKEN_SCHEMA.rateLimitLimit),
    primaryRateLimit,
    secondaryRateLimit: rateLimitWindow(rateLimits?.secondary),
    usageCredits: usageCredits(rateLimits?.credits),
    rateLimitId: stringAt(rateLimits, 'limit_id', 'limitId'),
    rateLimitName: stringAt(rateLimits, 'limit_name', 'limitName'),
    planType: stringAt(rateLimits, 'plan_type', 'planType'),
    rateLimitReachedType: stringAt(rateLimits, 'rate_limit_reached_type', 'rateLimitReachedType'),
    spendControlReached: booleanAt(rateLimits, 'spend_control_reached', 'spendControlReached'),
    rawEvidence: {
      lineNumber: event.lineNumber,
      timestamp: event.timestamp,
      type: event.type,
      payload: event.payload,
      rawText: event.rawText,
    },
  };
};
