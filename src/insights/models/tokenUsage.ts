/** One provider rate-limit window, as Codex records it. */
export interface RateLimitWindow {
  readonly usedPercent?: number;
  readonly windowMinutes?: number;
  readonly resetsAtEpochSeconds?: number;
}

export interface UsageCredits {
  readonly hasCredits?: boolean;
  readonly unlimited?: boolean;
  readonly balance?: string;
}

export interface TokenUsage {
  /** Cumulative for the session. */
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly cacheCreationInputTokens?: number;
  readonly reasoningOutputTokens?: number;
  readonly toolTokens?: number;
  readonly totalTokens?: number;
  /** The latest turn or context snapshot, when the provider records it separately. */
  readonly lastTurnInputTokens?: number;
  readonly lastTurnOutputTokens?: number;
  readonly lastTurnCachedInputTokens?: number;
  readonly lastTurnCacheCreationInputTokens?: number;
  readonly lastTurnReasoningOutputTokens?: number;
  readonly lastTurnTotalTokens?: number;
  /** Provider-reported model context window; never inferred from a model name. */
  readonly contextWindowTokens?: number;
  readonly modelName?: string;
  readonly durationMs?: number;
  readonly turnCount?: number;
  readonly serverWebSearchRequests?: number;
  readonly serverWebFetchRequests?: number;
  /** Legacy single rate-limit figures. */
  readonly rateLimitUsedPercent?: number;
  readonly rateLimitResetAt?: string;
  readonly rateLimitRemainingTokens?: number;
  readonly rateLimitLimitTokens?: number;
  readonly primaryRateLimit?: RateLimitWindow;
  readonly secondaryRateLimit?: RateLimitWindow;
  readonly usageCredits?: UsageCredits;
  readonly rateLimitId?: string;
  readonly rateLimitName?: string;
  readonly planType?: string;
  readonly rateLimitReachedType?: string;
  readonly spendControlReached?: boolean;
  readonly rawEvidence: Readonly<Record<string, unknown>>;
}
