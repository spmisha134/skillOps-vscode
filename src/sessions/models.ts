/** Provider-neutral integration model shared by Codex and Claude sessions. */
export interface SessionResumeTarget {
  readonly sessionId: string;
  readonly workingDirectory?: string;
  /** Model recorded in the session, offered as a choice when resuming. */
  readonly modelName?: string;
  /** Session this one was forked from, as recorded by the agent. Resumed by its own ID. */
  readonly forkedFromSessionId?: string;
  /**
   * Session whose messages this transcript starts with when the agent does not say why
   * (a Claude fork or continuation). Resumed by its own ID.
   */
  readonly continuedFromSessionId?: string;
}

interface ProviderSession {
  readonly resumeTarget: SessionResumeTarget;
  /** Short task summary shown in lists: the latest meaningful prompt. */
  readonly initialPrompt?: string;
  readonly skillNames: readonly string[];
  readonly lastModifiedMs: number;
  readonly sessionPath: string;
}

export interface CodexSession extends ProviderSession {
  readonly totalTokens?: number;
  /** Every meaningful prompt, in order. */
  readonly userPrompts: readonly string[];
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
  /** Latest meaningful prompt, summarized for display. */
  readonly initialPrompt?: string;
  readonly userPrompts: readonly string[];
  readonly modelName?: string;
  readonly forkedFromSessionId?: string;
  /** Spawned by another session's agent; only meaningful inside its parent. */
  readonly isSubagent: boolean;
}
