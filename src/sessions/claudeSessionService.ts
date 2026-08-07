import { promises as fs } from 'node:fs';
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
import { asString, parseJsonl } from '../insights/parser/jsonlParser';
import { discoverSkills } from '../insights/session/skillCatalog';
import { distinctCaseInsensitive } from '../system/textUtils';
import { summarizePrompt } from './codexSessionMetadata';
import { SESSION_MESSAGES } from './constants';
import type { ClaudeSession, ClaudeSessionsResult } from './models';

interface ClaudeCandidate {
  readonly session?: ClaudeSession;
  readonly warnings: readonly string[];
  readonly unrelated: boolean;
}

const firstPayloadString = (events: readonly RawEvent[], key: string): string | undefined =>
  events.map(({ payload }) => asString(payload?.[key])).find((value) => value !== undefined);

const readTranscripts = async (
  sessionPath: string,
): Promise<{ events: readonly RawEvent[]; warnings: readonly string[] }> => {
  const files = [sessionPath, ...(await claudeSubagentFiles(sessionPath))];
  const parsed = await Promise.all(
    files.map((file) =>
      fs
        .readFile(file, 'utf8')
        .then(parseJsonl)
        .catch((error: unknown) => ({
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
export const findClaudeProjectSessions = async (
  projectRoot: string,
  settings: InsightsSettings,
): Promise<ClaudeSessionsResult> => {
  const scan = await scanClaudeSessions(settings);
  const { skills } = await discoverSkills(projectRoot, 'claude');

  const candidates = await Promise.all(
    scan.files.map(async (file): Promise<ClaudeCandidate> => {
      const { events, warnings } = await readTranscripts(file.path);
      if (claudeBelongsToProject(events, projectRoot) !== true) {
        return { warnings, unrelated: true };
      }
      const skillData = claudeSkillData(events, skills);
      const [task] = claudeUserTexts(events);
      return {
        session: {
          resumeTarget: {
            sessionId:
              firstPayloadString(events, 'sessionId') ?? path.basename(file.fileName, '.jsonl'),
            workingDirectory: firstPayloadString(events, 'cwd'),
          },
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
