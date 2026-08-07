import { calculateEfficiency } from './analysis/efficiencyCalculator';
import { invocationCommand } from './analysis/skillUsageMatcher';
import type { InsightsReport, RunInsight } from './models/insight';
import type { InsightsSettings } from './models/settings';
import { discoverSkills } from './session/skillCatalog';
import { normalizeSettings } from './settings/insightsSettings';
import { PLATFORM_ADAPTERS } from './platformAdapters';
import type { InsightsPlatform } from './platform';
import { PLATFORM_NAMES } from './platform';

export const buildInsightsReport = async (
  projectRoot: string,
  rawSettings: InsightsSettings,
  platform: InsightsPlatform = 'codex',
): Promise<InsightsReport> => {
  const settings = normalizeSettings(rawSettings);
  const adapter = PLATFORM_ADAPTERS[platform];
  const [scan, skillDiscovery] = await Promise.all([
    adapter.scanSessions(settings),
    discoverSkills(projectRoot, platform),
  ]);
  const parsedSessions = await Promise.all(scan.files.map((file) => adapter.parseSession(file)));
  const projectSessions = parsedSessions
    .filter(({ session, parsed }) => adapter.belongsToProject(session, parsed.events, projectRoot))
    .sort(
      (left, right) =>
        right.session.lastModifiedMs - left.session.lastModifiedMs ||
        left.session.fileName.localeCompare(right.session.fileName),
    );

  const insights: RunInsight[] = projectSessions.map(({ session, parsed }) => {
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
    const identity = adapter.sessionIdentity(session, parsed.events);
    return {
      ...session,
      sessionId: identity.sessionId,
      workingDirectory: identity.workingDirectory,
      matchedSkillName: matchedSkillNames[0],
      matchedSkillNames,
      recordedSkillNames: recorded.length ? recorded : matchedSkillNames,
      invocationCommand: providerSkillData.command ?? invocationCommand(parsed.events),
      tokenUsage,
      efficiencySummary,
      warnings: [...parsed.warnings, ...efficiencySummary.warnings],
    };
  });

  return {
    insights,
    warnings: [...scan.warnings, ...parsedSessions.flatMap(({ parsed }) => parsed.warnings)],
    platform,
    platformName: PLATFORM_NAMES[platform],
  };
};
