import { belongsToProject } from '../insights/analysis/projectSessionMatcher';
import { matchSkills, recordedSkillNames } from '../insights/analysis/skillUsageMatcher';
import type { InsightsSettings } from '../insights/models/settings';
import { parseJsonlFile } from '../insights/parser/jsonlParser';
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
  readonly subagent: boolean;
}

/**
 * Finds resumable Codex sessions for the open workspace. Local files only; a
 * malformed transcript is skipped with a warning instead of failing the scan.
 */
export const findCodexProjectSessions = (
  projectRoot: string,
  settings: InsightsSettings,
): Promise<CodexSessionsResult> => findCodexSessions(projectRoot, settings, true);

/** Finds Codex sessions from every project, to fork one into the open workspace. */
export const findCodexForkableSessions = (
  targetProjectRoot: string,
  settings: InsightsSettings,
): Promise<CodexSessionsResult> => findCodexSessions(targetProjectRoot, settings, false);

const findCodexSessions = async (
  projectRoot: string,
  settings: InsightsSettings,
  restrictToProject: boolean,
): Promise<CodexSessionsResult> => {
  const scan = await scanSessions(settings);
  const { skills } = restrictToProject
    ? await discoverSkills(projectRoot, 'codex')
    : { skills: [] as readonly string[] };

  const candidates = await Promise.all(
    scan.files.map(async (file): Promise<CodexCandidate> => {
      const parsed = await parseJsonlFile(file.path).catch((error: unknown) => ({
        events: [],
        warnings: [
          `Could not read session file ${file.fileName}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        ],
      }));

      const skipped = {
        warnings: parsed.warnings,
        unrelated: false,
        unresolvable: false,
        subagent: false,
      };
      if (restrictToProject && belongsToProject(parsed.events, projectRoot) === false) {
        return { ...skipped, unrelated: true };
      }
      const metadata = extractCodexSessionMetadata(parsed.events, file.fileName);
      if (!metadata) return { ...skipped, unresolvable: true };
      if (metadata.isSubagent) return { ...skipped, subagent: true };
      return {
        session: {
          resumeTarget: {
            sessionId: metadata.sessionId,
            workingDirectory: metadata.workingDirectory,
            modelName: metadata.modelName,
            forkedFromSessionId: metadata.forkedFromSessionId,
          },
          initialPrompt: metadata.initialPrompt,
          userPrompts: metadata.userPrompts,
          skillNames: distinctCaseInsensitive([
            ...matchSkills(parsed.events, skills),
            ...recordedSkillNames(parsed.events),
          ]),
          lastModifiedMs: file.lastModifiedMs,
          totalTokens: extractTokenUsage(parsed.events)?.totalTokens,
          sessionPath: file.path,
        },
        ...skipped,
      };
    }),
  );

  const unrelated = candidates.filter((candidate) => candidate.unrelated).length;
  const unresolvable = candidates.filter((candidate) => candidate.unresolvable).length;
  const subagents = candidates.filter((candidate) => candidate.subagent).length;
  return {
    sessions: candidates
      .map((candidate) => candidate.session)
      .filter((session): session is CodexSession => session !== undefined),
    warnings: [
      ...new Set([
        ...scan.warnings,
        ...candidates.flatMap((candidate) => candidate.warnings),
        ...(unrelated ? [SESSION_MESSAGES.unrelatedCodex(unrelated)] : []),
        ...(subagents ? [SESSION_MESSAGES.hiddenCodexSubagents(subagents)] : []),
        ...(unresolvable ? [SESSION_MESSAGES.unresolvableCodex(unresolvable)] : []),
      ]),
    ],
  };
};
