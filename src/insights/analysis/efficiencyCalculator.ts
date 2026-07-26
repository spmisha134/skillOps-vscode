import { INSIGHTS_MESSAGES, INSIGHTS_THRESHOLDS } from '../constants';
import type { RawEvent } from '../models/codexEvent';
import type { EfficiencySummary } from '../models/insight';
import type { InsightsSettings } from '../models/settings';
import type { TokenUsage } from '../models/tokenUsage';

const SEARCH_MARKERS = [
  '"search_query"',
  '"find"',
  '"cmd":"rg',
  '"cmd":"grep',
  ' rg ',
  ' grep ',
] as const;

const ratio = (numerator?: number, denominator?: number): number | undefined =>
  numerator !== undefined && denominator !== undefined && denominator > 0
    ? numerator / denominator
    : undefined;

const sessionSizeWarnings = (sizeBytes: number, settings: InsightsSettings): readonly string[] =>
  sizeBytes >= settings.highOutputWarningBytes
    ? [INSIGHTS_MESSAGES.veryLargeSession(sizeBytes)]
    : sizeBytes >= settings.largeOutputWarningBytes
      ? [INSIGHTS_MESSAGES.largeSession(sizeBytes)]
      : [];

export const calculateEfficiency = (
  events: readonly RawEvent[],
  usage: TokenUsage | undefined,
  sizeBytes: number,
  settings: InsightsSettings,
): EfficiencySummary => {
  const searchCount = events.filter(({ rawText }) => {
    const normalized = rawText.toLowerCase();
    return SEARCH_MARKERS.some((marker) => normalized.includes(marker));
  }).length;
  const cachedInputRatio = ratio(usage?.cachedInputTokens, usage?.inputTokens);
  const reasoningOutputRatio = ratio(usage?.reasoningOutputTokens, usage?.outputTokens);

  return {
    outputInputRatio: ratio(usage?.outputTokens, usage?.inputTokens),
    cachedInputPercent: cachedInputRatio === undefined ? undefined : cachedInputRatio * 100,
    reasoningOutputPercent:
      reasoningOutputRatio === undefined ? undefined : reasoningOutputRatio * 100,
    searchCount,
    warnings: [
      ...(!usage ? [INSIGHTS_MESSAGES.noTokenUsage] : []),
      ...sessionSizeWarnings(sizeBytes, settings),
      ...(searchCount >= settings.manySearchesThreshold
        ? [INSIGHTS_MESSAGES.highSearchActivity(searchCount)]
        : []),
      ...(usage?.rateLimitUsedPercent !== undefined &&
      usage.rateLimitUsedPercent >= INSIGHTS_THRESHOLDS.rateLimitWarningPercent
        ? [INSIGHTS_MESSAGES.highRateLimit(usage.rateLimitUsedPercent)]
        : []),
    ],
  };
};
