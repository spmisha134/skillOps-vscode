import { promises as fs } from 'node:fs';
import { belongsToProject } from '../insights/analysis/projectSessionMatcher';
import { matchSkills, recordedSkillNames } from '../insights/analysis/skillUsageMatcher';
import type { InsightsSettings } from '../insights/models/settings';
import { parseJsonl } from '../insights/parser/jsonlParser';
import { scanSessions } from '../insights/session/codexSessionScanner';
import { discoverSkills } from '../insights/session/skillCatalog';
import { extractTokenUsage } from '../insights/usage/tokenUsageExtractor';
import { distinctCaseInsensitive } from '../system/textUtils';
import { extractCodexSessionMetadata } from './codexSessionMetadata';
import { SESSION_MESSAGES } from './constants';
import type { CodexSession, CodexSessionsResult } from './models';

interface CodexCandidate {
  readonly session?: CodexSession;
  readonly warnings: readonly string[];
  readonly unrelated: boolean;
  readonly unresolvable: boolean;
}

/**
 * Finds resumable Codex sessions for the open workspace. Local files only; a
 * malformed transcript is skipped with a warning instead of failing the scan.
 */
export const findCodexProjectSessions = async (
  projectRoot: string,
  settings: InsightsSettings,
): Promise<CodexSessionsResult> => {
  const scan = await scanSessions(settings);
  const { skills } = await discoverSkills(projectRoot, 'codex');

  const candidates = await Promise.all(
    scan.files.map(async (file): Promise<CodexCandidate> => {
      const parsed = await fs
        .readFile(file.path, 'utf8')
        .then(parseJsonl)
        .catch((error: unknown) => ({
          events: [],
          warnings: [
            `Could not read session file ${file.fileName}: ${
              error instanceof Error ? error.message : 'unknown error'
            }`,
          ],
        }));

      if (belongsToProject(parsed.events, projectRoot) === false) {
        return { warnings: parsed.warnings, unrelated: true, unresolvable: false };
      }
      const metadata = extractCodexSessionMetadata(parsed.events, file.fileName);
      if (!metadata) {
        return { warnings: parsed.warnings, unrelated: false, unresolvable: true };
      }
      return {
        session: {
          resumeTarget: {
            sessionId: metadata.sessionId,
            workingDirectory: metadata.workingDirectory,
          },
          initialPrompt: metadata.initialPrompt,
          skillNames: distinctCaseInsensitive([
            ...matchSkills(parsed.events, skills),
            ...recordedSkillNames(parsed.events),
          ]),
          lastModifiedMs: file.lastModifiedMs,
          totalTokens: extractTokenUsage(parsed.events)?.totalTokens,
          sessionPath: file.path,
        },
        warnings: parsed.warnings,
        unrelated: false,
        unresolvable: false,
      };
    }),
  );

  const unrelated = candidates.filter((candidate) => candidate.unrelated).length;
  const unresolvable = candidates.filter((candidate) => candidate.unresolvable).length;
  return {
    sessions: candidates
      .map((candidate) => candidate.session)
      .filter((session): session is CodexSession => session !== undefined),
    warnings: [
      ...new Set([
        ...scan.warnings,
        ...candidates.flatMap((candidate) => candidate.warnings),
        ...(unrelated ? [SESSION_MESSAGES.unrelatedCodex(unrelated)] : []),
        ...(unresolvable ? [SESSION_MESSAGES.unresolvableCodex(unresolvable)] : []),
      ]),
    ],
  };
};
