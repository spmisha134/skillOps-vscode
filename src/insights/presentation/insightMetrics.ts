import type { RunInsight } from '../models/insight';
import type { RateLimitWindow } from '../models/tokenUsage';
import type { InsightsPlatform } from '../platform';

/** One row of the Run Insights metrics table. */
export interface InsightMetric {
  readonly section: string;
  readonly name: string;
  readonly value: string;
  readonly explanation: string;
}

const integer = new Intl.NumberFormat('en-US');
export const formatInteger = (value: number): string => integer.format(Math.round(value));
export const formatPercent = (value: number): string => `${value.toFixed(1)}%`;

const pad = (value: number): string => String(value).padStart(2, '0');

/** Local date and time, `YYYY-MM-DDTHH:mm:ss`, like the IntelliJ plugin. */
export const formatLocalDateTime = (epochMs: number): string => {
  const date = new Date(epochMs);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
};

export const formatDuration = (ms: number): string =>
  ms >= 60_000
    ? `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1_000)}s`
    : `${Math.floor(ms / 1_000)}.${Math.floor((ms % 1_000) / 100)}s`;

const windowName = (minutes: number | undefined, fallback: string): string =>
  minutes === 300 ? '5-hour limit' : minutes === 10_080 ? 'Weekly limit' : fallback;

const windowLength = (minutes: number | undefined): string => {
  if (minutes === undefined) return 'reported';
  if (minutes % 10_080 === 0) return `${minutes / 10_080}-week`;
  if (minutes % 1_440 === 0) return `${minutes / 1_440}-day`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
};

const yesNo = (value: boolean | undefined): string | undefined =>
  value === undefined ? undefined : value ? 'Yes' : 'No';

const ifDefined = <T>(value: T | undefined, format: (value: T) => string): string | undefined =>
  value === undefined ? undefined : format(value);

/**
 * The metrics table, ported from the IntelliJ plugin: cumulative session tokens,
 * the latest context snapshot, context capacity, limits, credits, and activity.
 * Rows are only produced for values the provider actually recorded.
 */
export const insightMetrics = (
  insight: RunInsight,
  platform: InsightsPlatform,
): readonly InsightMetric[] => {
  const usage = insight.tokenUsage;
  const rows: InsightMetric[] = [];
  const metric = (
    section: string,
    name: string,
    value: string | number | undefined,
    explanation: string,
  ): void => {
    if (value !== undefined) rows.push({ section, name, value: String(value), explanation });
  };
  const token = (
    section: string,
    name: string,
    value: number | undefined,
    explanation: string,
  ): void => metric(section, name, ifDefined(value, formatInteger), explanation);

  const session = 'Session tokens';
  token(
    session,
    'Total',
    usage?.totalTokens,
    'Cumulative input and output tokens recorded for this session.',
  );
  token(
    session,
    'Input',
    usage?.inputTokens,
    'Context, instructions, prompts, files, and tool results sent to the model.',
  );
  token(
    session,
    'Output',
    usage?.outputTokens,
    'Tokens produced for responses, tool calls, and reported reasoning.',
  );
  token(
    session,
    'Cached input',
    usage?.cachedInputTokens,
    'Input reused from the provider cache; this is part of the input total.',
  );
  token(
    session,
    'Cache write',
    usage?.cacheCreationInputTokens,
    'Input written into the provider cache.',
  );
  token(
    session,
    'Reasoning output',
    usage?.reasoningOutputTokens,
    'Provider-reported reasoning tokens included in output usage.',
  );
  token(session, 'Tool', usage?.toolTokens, 'Provider-reported tokens used by tool calls.');

  const latest = platform === 'claude' ? 'Latest assistant call' : 'Latest context';
  token(
    latest,
    'Total',
    usage?.lastTurnTotalTokens,
    'Token usage in the latest provider snapshot, not the cumulative session total.',
  );
  token(
    latest,
    'Input',
    usage?.lastTurnInputTokens,
    'Input tokens in the latest provider snapshot.',
  );
  token(
    latest,
    'Output',
    usage?.lastTurnOutputTokens,
    'Output tokens in the latest provider snapshot.',
  );
  token(
    latest,
    'Cached input',
    usage?.lastTurnCachedInputTokens,
    'Cached input tokens in the latest provider snapshot.',
  );
  token(
    latest,
    'Cache write',
    usage?.lastTurnCacheCreationInputTokens,
    'Cache-write tokens in the latest provider snapshot.',
  );
  token(
    latest,
    'Reasoning output',
    usage?.lastTurnReasoningOutputTokens,
    'Reasoning tokens in the latest provider snapshot.',
  );

  token(
    'Context',
    'Model capacity',
    usage?.contextWindowTokens,
    'Maximum context capacity reported by the provider.',
  );
  if (usage?.contextWindowTokens !== undefined && usage.lastTurnTotalTokens !== undefined) {
    token(
      'Context',
      'Approximate capacity left',
      Math.max(usage.contextWindowTokens - usage.lastTurnTotalTokens, 0),
      'Estimated capacity at the latest snapshot; not account quota or billing allowance.',
    );
  }

  metric('Session', 'Model', usage?.modelName, 'Model recorded in the session transcript.');
  metric(
    'Session',
    'Duration',
    ifDefined(usage?.durationMs, formatDuration),
    'Provider-recorded session duration.',
  );
  metric('Session', 'Turns', usage?.turnCount, 'Number of recorded turns or assistant calls.');
  metric('Limits', 'Plan', usage?.planType, 'Subscription plan recorded by Codex.');
  metric(
    'Limits',
    'Limit name',
    usage?.rateLimitName,
    'Named model or limit pool reported by Codex.',
  );
  metric(
    'Limits',
    'Limit ID',
    usage?.rateLimitId,
    'Provider identifier for the active rate-limit pool.',
  );

  const window = (value: RateLimitWindow | undefined, fallback: string): void => {
    if (value === undefined) return;
    const name = windowName(value.windowMinutes, fallback);
    if (value.usedPercent !== undefined) {
      const left = Math.min(Math.max(100 - value.usedPercent, 0), 100);
      metric(
        'Limits',
        `${name} usage`,
        `${formatPercent(value.usedPercent)} used · ${formatPercent(left)} left`,
        `Usage in the provider's rolling ${windowLength(value.windowMinutes)} window.`,
      );
    }
    metric(
      'Limits',
      `${name} reset`,
      ifDefined(value.resetsAtEpochSeconds, (seconds) => formatLocalDateTime(seconds * 1_000)),
      'Local time when this limit window resets.',
    );
  };
  window(usage?.primaryRateLimit, 'Primary limit');
  window(usage?.secondaryRateLimit, 'Secondary limit');
  if (usage?.primaryRateLimit === undefined) {
    metric(
      'Limits',
      'Provider usage',
      ifDefined(usage?.rateLimitUsedPercent, formatPercent),
      'Provider rate-limit usage from a legacy transcript.',
    );
    metric(
      'Limits',
      'Provider reset',
      usage?.rateLimitResetAt,
      'Reset time reported by a legacy transcript.',
    );
  }
  if (usage?.rateLimitRemainingTokens !== undefined) {
    const of = ifDefined(usage.rateLimitLimitTokens, (limit) => ` of ${formatInteger(limit)}`);
    metric(
      'Limits',
      'Tokens remaining',
      `${formatInteger(usage.rateLimitRemainingTokens)}${of ?? ''}`,
      'Token allowance reported by a legacy provider record.',
    );
  }
  const credits = usage?.usageCredits;
  metric('Credits', 'Balance', credits?.balance, 'Credit balance recorded by Codex.');
  metric(
    'Credits',
    'Available',
    yesNo(credits?.hasCredits),
    'Whether Codex reports usable credits.',
  );
  metric(
    'Credits',
    'Unlimited',
    yesNo(credits?.unlimited),
    'Whether the credit allowance is unlimited.',
  );
  metric(
    'Limits',
    'Reached limit',
    usage?.rateLimitReachedType,
    'The rate-limit category currently reached.',
  );
  metric(
    'Limits',
    'Spend control reached',
    yesNo(usage?.spendControlReached),
    'Whether the account spend control has been reached.',
  );

  metric(
    'Activity',
    'Searches',
    insight.efficiencySummary.searchCount,
    'Detected repository or web-search activity.',
  );
  metric(
    'Activity',
    'Tool calls',
    insight.efficiencySummary.toolCallCount ?? 0,
    'Detected tool invocations in the transcript.',
  );
  metric(
    'Activity',
    'Server web searches',
    usage?.serverWebSearchRequests,
    'Provider-recorded server web-search calls.',
  );
  metric(
    'Activity',
    'Server web fetches',
    usage?.serverWebFetchRequests,
    'Provider-recorded server web-fetch calls.',
  );
  return rows;
};
