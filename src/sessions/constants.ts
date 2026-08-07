export const SESSION_LIMITS = {
  maxPromptLength: 180,
} as const;

export const SESSION_PATTERNS = {
  fileSessionId:
    /([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:\.jsonl)?$/,
  uuid: /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
} as const;

export const SESSION_EVENTS = {
  sessionMeta: 'session_meta',
  responseItem: 'response_item',
  userMessage: 'user_message',
  message: 'message',
  userRole: 'user',
} as const;

export const SESSION_MESSAGES = {
  noTaskSummary: '(No task summary recorded)',
  unrelatedCodex: (total: number) =>
    `Ignored ${total} Codex session(s) belonging to other projects.`,
  unresolvableCodex: (total: number) =>
    `Ignored ${total} Codex session(s) without a resumable session ID.`,
  unrelatedClaude: (total: number) =>
    `Ignored ${total} Claude session(s) belonging to other projects.`,
  noSessions: (platform: string) => `No ${platform} sessions were found for this workspace.`,
  launchFailed: (platform: string, detail: string) =>
    `Could not resume the ${platform} session: ${detail}`,
} as const;
