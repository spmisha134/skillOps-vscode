export interface InsightsSettings {
  readonly codexHomePath: string;
  readonly claudeHomePath: string;
  readonly geminiHomePath: string;
  readonly maxSessionsToScan: number;
  readonly autoRefreshEnabled: boolean;
  readonly refreshIntervalSeconds: number;
  readonly completedRunQuietPeriodSeconds: number;
  readonly fallbackCompletedRunQuietPeriodSeconds: number;
  readonly largeOutputWarningBytes: number;
  readonly highOutputWarningBytes: number;
  readonly manySearchesThreshold: number;
  readonly showStatusBarWidget: boolean;
  readonly enableSuggestions: boolean;
}
