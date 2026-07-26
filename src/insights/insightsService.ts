import { promises as fs } from 'node:fs';
import { calculateEfficiency } from './analysis/efficiencyCalculator';
import { belongsToProject } from './analysis/projectSessionMatcher';
import { invocationCommand, matchSkills, recordedSkillNames } from './analysis/skillUsageMatcher';
import type { InsightsReport, RunInsight } from './models/insight';
import type { InsightsSettings } from './models/settings';
import { parseJsonl } from './parser/jsonlParser';
import { scanSessions } from './session/codexSessionScanner';
import { discoverSkills } from './session/skillCatalog';
import { normalizeSettings } from './settings/insightsSettings';
import { extractTokenUsage } from './usage/tokenUsageExtractor';

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';

const parseSession = async (session: {
  readonly path: string;
  readonly fileName: string;
  readonly lastModifiedMs: number;
  readonly sizeBytes: number;
}) => {
  try {
    return { session, parsed: parseJsonl(await fs.readFile(session.path, 'utf8')) };
  } catch (error) {
    return {
      session,
      parsed: {
        events: [],
        warnings: [`Could not read JSONL file ${session.path}: ${errorMessage(error)}`],
      },
    };
  }
};

export const buildInsightsReport = async (
  projectRoot: string,
  rawSettings: InsightsSettings,
): Promise<InsightsReport> => {
  const settings = normalizeSettings(rawSettings);
  const [scan, skillDiscovery] = await Promise.all([
    scanSessions(settings),
    discoverSkills(projectRoot),
  ]);
  const parsedSessions = await Promise.all(scan.files.map(parseSession));
  const projectSessions = parsedSessions.filter(
    ({ parsed }) => belongsToProject(parsed.events, projectRoot) !== false,
  );

  const insights: RunInsight[] = projectSessions.map(({ session, parsed }) => {
    const tokenUsage = extractTokenUsage(parsed.events);
    const matchedSkillNames = matchSkills(parsed.events, skillDiscovery.skills);
    const recorded = recordedSkillNames(parsed.events);
    const efficiencySummary = calculateEfficiency(
      parsed.events,
      tokenUsage,
      session.sizeBytes,
      settings,
    );
    return {
      ...session,
      matchedSkillName: matchedSkillNames[0],
      matchedSkillNames,
      recordedSkillNames: recorded.length ? recorded : matchedSkillNames,
      invocationCommand: invocationCommand(parsed.events),
      tokenUsage,
      efficiencySummary,
      warnings: [...parsed.warnings, ...efficiencySummary.warnings],
    };
  });

  return {
    insights,
    warnings: [...scan.warnings, ...parsedSessions.flatMap(({ parsed }) => parsed.warnings)],
  };
};
