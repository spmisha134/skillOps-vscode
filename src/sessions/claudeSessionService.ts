import path from 'node:path';
import {
  claudeBelongsToProject,
  claudeSkillData,
  claudeSubagentFiles,
  claudeUserTexts,
  scanClaudeSessions,
} from '../insights/claude/claudeInsights';
import type { RawEvent } from '../insights/models/codexEvent';
import type { InsightsSettings } from '../insights/models/settings';
import { parseJsonlFile } from '../insights/parser/jsonlParser';
import { discoverSkills } from '../insights/session/skillCatalog';
import { distinctCaseInsensitive } from '../system/textUtils';
import { summarizePrompt } from './codexSessionMetadata';
import { SESSION_MESSAGES } from './constants';
import { claudeResumeTarget } from './claudeResumeTarget';
import type { ClaudeSession, ClaudeSessionsResult } from './models';

interface ClaudeCandidate {
  readonly session?: ClaudeSession;
  readonly warnings: readonly string[];
  readonly unrelated: boolean;
}

const readTranscripts = async (
  sessionPath: string,
): Promise<{ events: readonly RawEvent[]; warnings: readonly string[] }> => {
  const files = [sessionPath, ...(await claudeSubagentFiles(sessionPath))];
  const parsed = await Promise.all(
    files.map((file) =>
      parseJsonlFile(file).catch((error: unknown) => ({
        events: [],
        warnings: [
          `Could not read transcript ${path.basename(file)}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        ],
      })),
    ),
  );
  return {
    events: parsed.flatMap(({ events }) => events),
    warnings: parsed.flatMap(({ warnings }) => warnings),
  };
};

/**
 * Finds resumable Claude Code transcripts for the open workspace. Incomplete
 * transcripts are skipped without preventing other sessions from being listed.
 */
export const findClaudeProjectSessions = (
  projectRoot: string,
  settings: InsightsSettings,
): Promise<ClaudeSessionsResult> => findClaudeSessions(projectRoot, settings, true);

/** Finds Claude transcripts from every project, to fork one into the open workspace. */
export const findClaudeForkableSessions = (
  targetProjectRoot: string,
  settings: InsightsSettings,
): Promise<ClaudeSessionsResult> => findClaudeSessions(targetProjectRoot, settings, false);

const findClaudeSessions = async (
  projectRoot: string,
  settings: InsightsSettings,
  restrictToProject: boolean,
): Promise<ClaudeSessionsResult> => {
  const scan = await scanClaudeSessions(settings);
  const { skills } = restrictToProject
    ? await discoverSkills(projectRoot, 'claude')
    : { skills: [] as readonly string[] };

  const candidates = await Promise.all(
    scan.files.map(async (file): Promise<ClaudeCandidate> => {
      const { events, warnings } = await readTranscripts(file.path);
      if (restrictToProject && claudeBelongsToProject(events, projectRoot) !== true) {
        return { warnings, unrelated: true };
      }
      const resumeTarget = claudeResumeTarget(events, file.fileName);
      if (!resumeTarget) return { warnings, unrelated: false };
      const skillData = claudeSkillData(events, skills);
      const task = claudeUserTexts(events).at(-1);
      return {
        session: {
          resumeTarget,
          initialPrompt: task === undefined ? undefined : summarizePrompt(task),
          skillNames: distinctCaseInsensitive([...skillData.recorded, ...skillData.matched]),
          lastModifiedMs: file.lastModifiedMs,
          sessionPath: file.path,
        },
        warnings,
        unrelated: false,
      };
    }),
  );

  const unrelated = candidates.filter((candidate) => candidate.unrelated).length;
  return {
    sessions: candidates
      .map((candidate) => candidate.session)
      .filter((session): session is ClaudeSession => session !== undefined),
    warnings: [
      ...new Set([
        ...scan.warnings,
        ...candidates.flatMap((candidate) => candidate.warnings),
        ...(unrelated ? [SESSION_MESSAGES.unrelatedClaude(unrelated)] : []),
      ]),
    ],
  };
};
