import { calculateEfficiency } from './analysis/efficiencyCalculator';
import { invocationCommand } from './analysis/skillUsageMatcher';
import { INSIGHTS_LIMITS } from './constants';
import type { InsightsReport, RunInsight } from './models/insight';
import type { InsightsSettings } from './models/settings';
import { latestEventTimeMs, throwIfCancelled } from './parser/jsonlParser';
import { discoverSkills } from './session/skillCatalog';
import { normalizeSettings } from './settings/insightsSettings';
import { PLATFORM_ADAPTERS, type ScannedSession } from './platformAdapters';
import type { InsightsPlatform } from './platform';
import { PLATFORM_NAMES } from './platform';

/** Runs `task` over `items` with at most `limit` in flight, keeping input order. */
const mapLimited = async <T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

interface SessionOutcome {
  readonly insight?: RunInsight;
  readonly warnings: readonly string[];
  readonly hiddenSubagent: boolean;
}

/**
 * Builds Run Insights for the workspace. Each transcript is streamed, reduced to its
 * insight, and released before the next one, so memory stays bounded by the
 * concurrency limit rather than the scan limit. Aborting `signal` stops the scan.
 */
export const buildInsightsReport = async (
  projectRoot: string,
  rawSettings: InsightsSettings,
  platform: InsightsPlatform = 'codex',
  signal?: AbortSignal,
): Promise<InsightsReport> => {
  const settings = normalizeSettings(rawSettings);
  const adapter = PLATFORM_ADAPTERS[platform];
  const [scan, skillDiscovery] = await Promise.all([
    adapter.scanSessions(settings),
    discoverSkills(projectRoot, platform),
  ]);
  throwIfCancelled(signal);

  const analyze = async (file: ScannedSession): Promise<SessionOutcome> => {
    const { session, parsed } = await adapter.parseSession(file, signal);
    if (!adapter.belongsToProject(session, parsed.events, projectRoot)) {
      return { warnings: parsed.warnings, hiddenSubagent: false };
    }
    const identity = adapter.sessionIdentity(session, parsed.events);
    if (identity.isSubagent) return { warnings: parsed.warnings, hiddenSubagent: true };

    const tokenUsage = adapter.extractUsage(parsed.events);
    const providerSkillData = adapter.skillData(parsed.events, skillDiscovery.skills);
    const matchedSkillNames = providerSkillData.matched;
    const recorded = providerSkillData.recorded;
    const baseEfficiency = calculateEfficiency(
      parsed.events,
      tokenUsage,
      session.sizeBytes,
      settings,
    );
    const activity = adapter.activity(parsed.events);
    const efficiencySummary = {
      ...baseEfficiency,
      ...(activity ?? {}),
      ...(adapter.adjustEfficiency(tokenUsage) ?? {}),
    };
    return {
      warnings: parsed.warnings,
      hiddenSubagent: false,
      insight: {
        ...session,
        // When the run last did something, not when the file was last touched.
        lastModifiedMs: latestEventTimeMs(parsed.events) ?? session.lastModifiedMs,
        sessionId: identity.sessionId,
        workingDirectory: identity.workingDirectory,
        forkedFromSessionId: identity.forkedFromSessionId,
        continuedFromSessionId: identity.continuedFromSessionId,
        matchedSkillName: matchedSkillNames[0],
        matchedSkillNames,
        recordedSkillNames: recorded.length ? recorded : matchedSkillNames,
        invocationCommand: providerSkillData.command ?? invocationCommand(parsed.events),
        prompts: adapter.prompts(parsed.events),
        tokenUsage,
        efficiencySummary,
        warnings: [...parsed.warnings, ...efficiencySummary.warnings],
      },
    };
  };

  const outcomes = await mapLimited(scan.files, INSIGHTS_LIMITS.parseConcurrency, analyze);
  throwIfCancelled(signal);

  const insights = outcomes
    .map((outcome) => outcome.insight)
    .filter((insight): insight is RunInsight => insight !== undefined)
    .sort(
      (left, right) =>
        right.lastModifiedMs - left.lastModifiedMs || left.fileName.localeCompare(right.fileName),
    );
  const hiddenSubagents = outcomes.filter((outcome) => outcome.hiddenSubagent).length;

  return {
    insights,
    warnings: [
      ...scan.warnings,
      ...outcomes.flatMap((outcome) => outcome.warnings),
      ...(hiddenSubagents
        ? [`Hid ${hiddenSubagents} Codex subagent session(s); open their parent session instead.`]
        : []),
    ],
    platform,
    platformName: PLATFORM_NAMES[platform],
  };
};
