const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

export const codexResumeCommand = (sessionId: string): string => `codex resume ${sessionId}`;

export const claudeResumeCommand = (sessionId: string): string => `claude --resume ${sessionId}`;

/** Continue the most recent Claude session in the working directory. */
export const claudeContinueCommand = (): string => 'claude --continue';

/** Claude's own interactive session picker. */
export const claudeSessionPickerCommand = (): string => 'claude --resume';

export const claudeNamedSessionCommand = (name: string): string =>
  `claude -n ${shellQuote(name.trim())}`;
