import { INSIGHTS_MESSAGES, INSIGHTS_WARNING_PREFIX } from '../../insights/constants';
import type { InsightsReport, RunInsight } from '../../insights/models/insight';
import type { TokenUsage } from '../../insights/models/tokenUsage';
import type { InsightsPlatform } from '../../insights/platform';
import {
  formatInteger,
  formatLocalDateTime,
  formatPercent,
  insightMetrics,
} from '../../insights/presentation/insightMetrics';
import { claudeResumeCommand, codexResumeCommand } from '../../sessions/resumeCommands';
import { distinctCaseInsensitive } from '../../system/textUtils';
import type { MetricViewModel, RunInsightsViewModel } from './protocol';

const NO_SKILL = 'No skill';
/** Prompt history shown per run; older prompts are dropped first. */
const MAX_PROMPTS = 20;

export const runViewId = (run: RunInsight): string => `${run.fileName}:${run.lastModifiedMs}`;

/** Gemini has no supported resume command, so its runs only expose the ID. */
export const resumeCommandFor = (
  platform: InsightsPlatform,
  sessionId: string | undefined,
): string | undefined => {
  if (sessionId == null) return undefined;
  if (platform === 'codex') return codexResumeCommand(sessionId);
  return platform === 'claude' ? claudeResumeCommand(sessionId) : undefined;
};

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

/** Headline cards: cumulative session totals plus the latest context size. */
const tokenMetrics = (
  usage: TokenUsage | undefined,
  platform: InsightsPlatform,
): readonly MetricViewModel[] =>
  usage
    ? [
        ...optionalMetric('Total', usage.totalTokens, formatInteger),
        ...optionalMetric('Input', usage.inputTokens, formatInteger),
        ...optionalMetric('Output', usage.outputTokens, formatInteger),
        ...optionalMetric('Cached', usage.cachedInputTokens, formatInteger),
        ...optionalMetric('Cache write', usage.cacheCreationInputTokens, formatInteger),
        ...optionalMetric('Reasoning', usage.reasoningOutputTokens, formatInteger),
        ...optionalMetric('Tool', usage.toolTokens, formatInteger),
        ...optionalMetric(
          platform === 'claude' ? 'Latest call' : 'Latest context',
          usage.lastTurnTotalTokens,
          formatInteger,
        ),
        ...optionalMetric(
          'Rate limit',
          usage.primaryRateLimit?.usedPercent ?? usage.rateLimitUsedPercent,
          formatPercent,
        ),
      ]
    : [{ label: 'Token usage', value: 'Not available' }];

const relationLabel = (run: RunInsight): string | undefined =>
  run.forkedFromSessionId
    ? `Fork of ${run.forkedFromSessionId.slice(0, 8)}`
    : run.continuedFromSessionId
      ? `Continued from ${run.continuedFromSessionId.slice(0, 8)}`
      : undefined;

const efficiencyMetrics = (insight: RunInsight): readonly MetricViewModel[] => [
  ...optionalMetric('Output/input ratio', insight.efficiencySummary.outputInputRatio, (value) =>
    value.toFixed(2),
  ),
  ...optionalMetric('Cached input', insight.efficiencySummary.cachedInputPercent, formatPercent),
  ...optionalMetric(
    'Reasoning output',
    insight.efficiencySummary.reasoningOutputPercent,
    formatPercent,
  ),
  { label: 'Searches', value: String(insight.efficiencySummary.searchCount) },
  ...optionalMetric('Tool calls', insight.efficiencySummary.toolCallCount, String),
];

const improvementAdvice = (warning: string): string => {
  if (
    warning.startsWith(INSIGHTS_WARNING_PREFIX.veryLargeSession) ||
    warning.startsWith(INSIGHTS_WARNING_PREFIX.largeSession)
  )
    return 'Start a new session for a separate task and avoid returning unnecessarily large command output.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.highSearchActivity))
    return 'Narrow the request and point the agent to the relevant files or package when they are known.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.highRateLimit))
    return 'Wait for the rate-limit window to reset or reduce repeated large-context requests.';
  if (warning.startsWith(INSIGHTS_WARNING_PREFIX.noTokenUsage))
    return 'Let the turn finish, then reopen Run Insights so its final token event can be read.';
  return 'Review the session scope and run a smaller, focused task.';
};

export const toViewModel = (
  report: InsightsReport,
  enableSuggestions = true,
  selectedRunId?: string,
): RunInsightsViewModel => ({
  platformName: report.platformName,
  warnings: report.warnings,
  selectedRunId,
  emptyMessage: report.insights.length
    ? undefined
    : INSIGHTS_MESSAGES.noProjectSessions(report.platformName),
  runs: report.insights.map((run) => ({
    id: runViewId(run),
    skillNames: displayNames(run),
    updated: formatLocalDateTime(run.lastModifiedMs),
    command: run.invocationCommand,
    sessionId: run.sessionId,
    shortSessionId: run.sessionId?.slice(0, 8),
    resumeCommand: resumeCommandFor(report.platform, run.sessionId),
    relation: relationLabel(run),
    tokens: tokenMetrics(run.tokenUsage, report.platform),
    efficiency: efficiencyMetrics(run),
    metrics: insightMetrics(run, report.platform),
    prompts: (run.prompts ?? []).slice(-MAX_PROMPTS),
    notes: run.warnings.map((warning) => ({
      warning,
      advice: enableSuggestions ? improvementAdvice(warning) : '',
    })),
  })),
});
