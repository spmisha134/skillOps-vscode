export const scope = 'runInsights' as const;

export interface MetricViewModel {
  readonly label: string;
  readonly value: string;
}

/** A metrics-table row: what was measured, its value, and what it means. */
export interface MetricRowViewModel {
  readonly section: string;
  readonly name: string;
  readonly value: string;
  readonly explanation: string;
}

export interface NoteViewModel {
  readonly warning: string;
  readonly advice: string;
}

export interface RunViewModel {
  readonly id: string;
  readonly skillNames: readonly string[];
  readonly updated: string;
  readonly command?: string;
  /** Resumable session identity, absent when the transcript records none. */
  readonly sessionId?: string;
  readonly shortSessionId?: string;
  /** Absent when the platform has no supported resume command. */
  readonly resumeCommand?: string;
  /** "Fork of …" or "Continued from …" when the session derives from another one. */
  readonly relation?: string;
  readonly tokens: readonly MetricViewModel[];
  readonly efficiency: readonly MetricViewModel[];
  /** Full metrics table with explanations; optional so older payloads still render. */
  readonly metrics?: readonly MetricRowViewModel[];
  /** Meaningful prompts in recorded order. */
  readonly prompts?: readonly string[];
  readonly notes: readonly NoteViewModel[];
}

export interface RunInsightsViewModel {
  readonly platformName: string;
  readonly runs: readonly RunViewModel[];
  readonly warnings: readonly string[];
  readonly emptyMessage?: string;
  readonly selectedRunId?: string;
}

export const RUN_INSIGHTS_MESSAGE = {
  ready: `${scope}/ready`,
  refresh: `${scope}/refresh`,
  loading: `${scope}/loading`,
  report: `${scope}/report`,
  error: `${scope}/error`,
  resume: `${scope}/resume`,
  copySessionId: `${scope}/copySessionId`,
} as const;

export type WebviewToExtensionMessage =
  | { readonly type: typeof RUN_INSIGHTS_MESSAGE.ready }
  | { readonly type: typeof RUN_INSIGHTS_MESSAGE.refresh }
  | { readonly type: typeof RUN_INSIGHTS_MESSAGE.resume; readonly runId: string }
  | { readonly type: typeof RUN_INSIGHTS_MESSAGE.copySessionId; readonly sessionId: string };
export type ExtensionToWebviewMessage =
  | {
      readonly type: typeof RUN_INSIGHTS_MESSAGE.loading;
      readonly requestId: number;
      readonly platformName: string;
    }
  | {
      readonly type: typeof RUN_INSIGHTS_MESSAGE.report;
      readonly requestId: number;
      readonly value: RunInsightsViewModel;
    }
  | {
      readonly type: typeof RUN_INSIGHTS_MESSAGE.error;
      readonly requestId: number;
      readonly platformName: string;
      readonly message: string;
    };
