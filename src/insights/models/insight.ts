import type { InsightsPlatform } from '../platform';
import type { SessionFile } from './session';
import type { TokenUsage } from './tokenUsage';

export interface EfficiencySummary {
  readonly outputInputRatio?: number;
  readonly cachedInputPercent?: number;
  readonly reasoningOutputPercent?: number;
  readonly searchCount: number;
  readonly toolCallCount?: number;
  readonly warnings: readonly string[];
}

export interface RunInsight extends SessionFile {
  /** Resumable session identifier recorded in the transcript, when one exists. */
  readonly sessionId?: string;
  readonly workingDirectory?: string;
  readonly forkedFromSessionId?: string;
  readonly continuedFromSessionId?: string;
  readonly matchedSkillName?: string;
  readonly matchedSkillNames: readonly string[];
  readonly recordedSkillNames: readonly string[];
  readonly invocationCommand?: string;
  /** Meaningful prompts in recorded order. */
  readonly prompts?: readonly string[];
  readonly tokenUsage?: TokenUsage;
  readonly efficiencySummary: EfficiencySummary;
  readonly warnings: readonly string[];
}

export interface InsightsReport {
  readonly insights: readonly RunInsight[];
  readonly warnings: readonly string[];
  readonly platform: InsightsPlatform;
  readonly platformName: string;
}
