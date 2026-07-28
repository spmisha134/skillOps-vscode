export interface TokenUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly cacheCreationInputTokens?: number;
  readonly reasoningOutputTokens?: number;
  readonly toolTokens?: number;
  readonly totalTokens?: number;
  readonly rateLimitUsedPercent?: number;
  readonly rateLimitResetAt?: string;
  readonly rawEvidence: Readonly<Record<string, unknown>>;
}
