import { promises as fs } from 'node:fs';
import { claudeResumeTarget } from '../sessions/claudeResumeTarget';
import { codexPrompts } from '../sessions/codexPromptSummary';
import { extractCodexSessionMetadata } from '../sessions/codexSessionMetadata';
import { belongsToProject } from './analysis/projectSessionMatcher';
import { invocationCommand, matchSkills, recordedSkillNames } from './analysis/skillUsageMatcher';
import {
  claudeActivity,
  claudeBelongsToProject,
  claudeSkillData,
  claudeSubagentFiles,
  claudeUserTexts,
  extractClaudeUsage,
  scanClaudeSessions,
} from './claude/claudeInsights';
import type { InsightsPlatform } from './platform';
import {
  extractGeminiUsage,
  geminiActivity,
  geminiSkillData,
  scanGeminiSessions,
} from './gemini/geminiInsights';
import type { RawEvent } from './models/codexEvent';
import type { EfficiencySummary } from './models/insight';
import type { SessionFile } from './models/session';
import type { InsightsSettings } from './models/settings';
import type { TokenUsage } from './models/tokenUsage';
import { InsightsCancelledError, asString, parseJsonlFile } from './parser/jsonlParser';
import { scanSessions } from './session/codexSessionScanner';
import { extractTokenUsage } from './usage/tokenUsageExtractor';

export interface ScannedSession extends SessionFile {
  readonly projectRoot?: string;
}

export interface ParsedSession {
  readonly events: readonly RawEvent[];
  readonly warnings: readonly string[];
}

export interface SkillData {
  readonly recorded: readonly string[];
  readonly matched: readonly string[];
  readonly command?: string;
}

export interface Activity {
  readonly toolCallCount: number;
  readonly searchCount: number;
}

/** Identity a run can be resumed with, when the provider records one. */
export interface SessionIdentity {
  readonly sessionId?: string;
  readonly workingDirectory?: string;
  readonly forkedFromSessionId?: string;
  readonly continuedFromSessionId?: string;
  /** Codex subagent sessions belong inside their parent session and are not listed. */
  readonly isSubagent?: boolean;
}

export interface PlatformAdapter {
  scanSessions(
    settings: InsightsSettings,
  ): Promise<{ files: readonly ScannedSession[]; warnings: readonly string[] }>;
  parseSession(
    session: ScannedSession,
    signal?: AbortSignal,
  ): Promise<{ session: ScannedSession; parsed: ParsedSession }>;
  belongsToProject(
    session: ScannedSession,
    events: readonly RawEvent[],
    projectRoot: string,
  ): boolean;
  extractUsage(events: readonly RawEvent[]): TokenUsage | undefined;
  skillData(events: readonly RawEvent[], skills: readonly string[]): SkillData;
  activity(events: readonly RawEvent[]): Activity | undefined;
  adjustEfficiency(tokenUsage: TokenUsage | undefined): Partial<EfficiencySummary> | undefined;
  sessionIdentity(session: ScannedSession, events: readonly RawEvent[]): SessionIdentity;
  /** Meaningful prompts in recorded order. */
  prompts(events: readonly RawEvent[]): readonly string[];
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'unknown error';

const readAndParse = async <T extends ScannedSession>(
  session: T,
  signal?: AbortSignal,
): Promise<{ session: T; parsed: ParsedSession }> => {
  try {
    return { session, parsed: await parseJsonlFile(session.path, signal) };
  } catch (error) {
    if (error instanceof InsightsCancelledError) throw error;
    return {
      session,
      parsed: {
        events: [],
        warnings: [`Could not read JSONL file ${session.path}: ${errorMessage(error)}`],
      },
    };
  }
};

const readAndParseClaudeSession = async <T extends ScannedSession>(
  session: T,
  signal?: AbortSignal,
): Promise<{ session: T; parsed: ParsedSession }> => {
  const subagents = await claudeSubagentFiles(session.path);
  const results = await Promise.all(
    [session.path, ...subagents].map(async (file) => {
      try {
        return {
          file,
          parsed: await parseJsonlFile(file, signal),
          size: (await fs.stat(file)).size,
        };
      } catch (error) {
        if (error instanceof InsightsCancelledError) throw error;
        return {
          file,
          parsed: {
            events: [],
            warnings: [`Could not read JSONL file ${file}: ${errorMessage(error)}`],
          },
          size: 0,
        };
      }
    }),
  );
  return {
    session: { ...session, sizeBytes: results.reduce((total, result) => total + result.size, 0) },
    parsed: {
      events: results.flatMap(({ parsed }) => parsed.events),
      warnings: results.flatMap(({ parsed }) => parsed.warnings),
    },
  };
};

const firstPayloadString = (events: readonly RawEvent[], key: string): string | undefined =>
  events.map(({ payload }) => asString(payload?.[key])).find((value) => value !== undefined);

const codexAdapter: PlatformAdapter = {
  scanSessions,
  parseSession: readAndParse,
  belongsToProject: (_session, events, projectRoot) =>
    belongsToProject(events, projectRoot) !== false,
  extractUsage: extractTokenUsage,
  skillData: (events, skills) => ({
    recorded: recordedSkillNames(events),
    matched: matchSkills(events, skills),
    command: invocationCommand(events),
  }),
  activity: () => undefined,
  adjustEfficiency: () => undefined,
  sessionIdentity: (session, events) => {
    const metadata = extractCodexSessionMetadata(events, session.fileName);
    return {
      sessionId: metadata?.sessionId,
      workingDirectory: metadata?.workingDirectory,
      forkedFromSessionId: metadata?.forkedFromSessionId,
      isSubagent: metadata?.isSubagent,
    };
  },
  prompts: codexPrompts,
};

const claudeAdapter: PlatformAdapter = {
  scanSessions: scanClaudeSessions,
  parseSession: readAndParseClaudeSession,
  belongsToProject: (_session, events, projectRoot) =>
    claudeBelongsToProject(events, projectRoot) === true,
  extractUsage: extractClaudeUsage,
  skillData: claudeSkillData,
  activity: claudeActivity,
  adjustEfficiency: (tokenUsage) => {
    const effectiveInput =
      (tokenUsage?.inputTokens ?? 0) +
      (tokenUsage?.cachedInputTokens ?? 0) +
      (tokenUsage?.cacheCreationInputTokens ?? 0);
    if (!effectiveInput) return undefined;
    return {
      outputInputRatio: (tokenUsage?.outputTokens ?? 0) / effectiveInput,
      cachedInputPercent: ((tokenUsage?.cachedInputTokens ?? 0) / effectiveInput) * 100,
      reasoningOutputPercent: undefined,
    };
  },
  sessionIdentity: (session, events) => {
    const target = claudeResumeTarget(events, session.fileName);
    return {
      sessionId: target?.sessionId,
      workingDirectory: target?.workingDirectory,
      continuedFromSessionId: target?.continuedFromSessionId,
    };
  },
  prompts: claudeUserTexts,
};

const geminiAdapter: PlatformAdapter = {
  scanSessions: scanGeminiSessions,
  parseSession: readAndParse,
  belongsToProject: (session, _events, projectRoot) => session.projectRoot === projectRoot,
  extractUsage: extractGeminiUsage,
  skillData: geminiSkillData,
  activity: geminiActivity,
  adjustEfficiency: () => undefined,
  sessionIdentity: (session, events) => ({
    sessionId: firstPayloadString(events, 'sessionId'),
    workingDirectory: session.projectRoot,
  }),
  prompts: () => [],
};

export const PLATFORM_ADAPTERS: Readonly<Record<InsightsPlatform, PlatformAdapter>> = {
  codex: codexAdapter,
  claude: claudeAdapter,
  gemini: geminiAdapter,
};
