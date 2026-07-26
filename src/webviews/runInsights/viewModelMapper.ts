import { INSIGHTS_MESSAGES, INSIGHTS_WARNING_PREFIX } from '../../insights/constants';
import type { InsightsReport, RunInsight } from '../../insights/models/insight';
import type { TokenUsage } from '../../insights/models/tokenUsage';
import type { MetricViewModel, RunInsightsViewModel } from './protocol';

const NO_SKILL = 'No skill';
const integer = new Intl.NumberFormat();

export const runViewId = (run: RunInsight): string => `${run.fileName}:${run.lastModifiedMs}`;

const distinctCaseInsensitive = (values: readonly string[]): string[] =>
  values.filter(
    (value, index) =>
      values.findIndex((candidate) => candidate.toLowerCase() === value.toLowerCase()) === index,
  );

const displayNames = (insight: RunInsight): string[] => {
  const names = distinctCaseInsensitive([
    ...insight.matchedSkillNames,
    ...insight.recordedSkillNames,
  ]);
  return names.length ? names : [NO_SKILL];
};

const optionalMetric = (
  label: string,
  value: number | undefined,
  format: (value: number) => string,
): readonly MetricViewModel[] => (value === undefined ? [] : [{ label, value: format(value) }]);

const tokenMetrics = (usage: TokenUsage | undefined): readonly MetricViewModel[] =>
  usage
    ? [
        ...optionalMetric('Total', usage.totalTokens, integer.format),
        ...optionalMetric('Input', usage.inputTokens, integer.format),
        ...optionalMetric('Output', usage.outputTokens, integer.format),
        ...optionalMetric('Cached', usage.cachedInputTokens, integer.format),
        ...optionalMetric('Reasoning', usage.reasoningOutputTokens, integer.format),
        ...optionalMetric(
          'Rate limit',
          usage.rateLimitUsedPercent,
          (value) => `${value.toFixed(1)}%`,
        ),
      ]
    : [{ label: 'Token usage', value: 'Not available' }];

const efficiencyMetrics = (insight: RunInsight): readonly MetricViewModel[] => [
  ...optionalMetric('Output/input ratio', insight.efficiencySummary.outputInputRatio, (value) =>
    value.toFixed(2),
  ),
  ...optionalMetric(
    'Cached input',
    insight.efficiencySummary.cachedInputPercent,
    (value) => `${value.toFixed(1)}%`,
  ),
  ...optionalMetric(
    'Reasoning output',
    insight.efficiencySummary.reasoningOutputPercent,
    (value) => `${value.toFixed(1)}%`,
  ),
  { label: 'Searches', value: String(insight.efficiencySummary.searchCount) },
];

const improvementAdvice = (warning: string): string => {
  if (
    warning.startsWith(INSIGHTS_WARNING_PREFIX.veryLargeSession) ||
    warning.startsWith(INSIGHTS_WARNING_PREFIX.largeSession)
  )
    return 'Start a new Codex session for a separate task and avoid returning unnecessarily large command output.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.highSearchActivity))
    return 'Narrow the request and point Codex to the relevant files or package when they are known.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.highRateLimit))
    return 'Wait for the rate-limit window to reset or reduce repeated large-context requests.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.noTokenUsage))
    return 'Let the Codex turn finish, then reopen Run Insights so its final token event can be read.';
  return 'Review the session scope and run a smaller, focused Codex task.';
};

export const toViewModel = (
  report: InsightsReport,
  enableSuggestions = true,
  selectedRunId?: string,
): RunInsightsViewModel => ({
  warnings: report.warnings,
  selectedRunId,
  emptyMessage: report.insights.length ? undefined : INSIGHTS_MESSAGES.noProjectSessions,
  runs: report.insights.map((run) => ({
    id: runViewId(run),
    skillNames: displayNames(run),
    updated: new Date(run.lastModifiedMs).toISOString().replace('Z', ''),
    command: run.invocationCommand,
    tokens: tokenMetrics(run.tokenUsage),
    efficiency: efficiencyMetrics(run),
    notes: run.warnings.map((warning) => ({
      warning,
      advice: enableSuggestions ? improvementAdvice(warning) : '',
    })),
  })),
});
