/** Provider-neutral integration model shared by Codex and Claude sessions. */
export interface SessionResumeTarget {
  readonly sessionId: string;
  readonly workingDirectory?: string;
}

interface ProviderSession {
  readonly resumeTarget: SessionResumeTarget;
  readonly initialPrompt?: string;
  readonly skillNames: readonly string[];
  readonly lastModifiedMs: number;
  readonly sessionPath: string;
}

export interface CodexSession extends ProviderSession {
  readonly totalTokens?: number;
}

export type ClaudeSession = ProviderSession;

export interface SessionsResult<TSession extends ProviderSession> {
  readonly sessions: readonly TSession[];
  readonly warnings: readonly string[];
}

export type CodexSessionsResult = SessionsResult<CodexSession>;
export type ClaudeSessionsResult = SessionsResult<ClaudeSession>;

export interface CodexSessionMetadata {
  readonly sessionId: string;
  readonly workingDirectory?: string;
  readonly initialPrompt?: string;
}
