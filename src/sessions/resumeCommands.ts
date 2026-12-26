import { SESSION_PATTERNS } from './constants';
import {
  type ClaudePermissionMode,
  type CodexPermissionMode,
  claudePermissionArguments,
  codexPermissionArguments,
} from './permissions';

/** Quotes one shell argument for POSIX shells. */
export const shellQuote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

/** Claude session IDs are UUIDs; anything else is refused before it reaches a terminal. */
export const isValidClaudeSessionId = (value: string): boolean => SESSION_PATTERNS.uuid.test(value);

const modelArgument = (modelName?: string): string => {
  const model = modelName?.trim();
  return model ? ` --model ${shellQuote(model)}` : '';
};

const requireClaudeSessionId = (sessionId: string): string => {
  if (!isValidClaudeSessionId(sessionId)) throw new Error('Invalid Claude session ID.');
  return sessionId;
};

const requireCodexSessionId = (sessionId: string): string => {
  if (!SESSION_PATTERNS.uuid.test(sessionId)) throw new Error('Invalid Codex session ID.');
  return sessionId;
};

const claudePrefix = (modelName: string | undefined, mode: ClaudePermissionMode): string =>
  `claude${modelArgument(modelName)}${claudePermissionArguments(mode)}`;

export const codexResumeCommand = (
  sessionId: string,
  modelName?: string,
  mode: CodexPermissionMode = 'restore',
): string =>
  `codex${codexPermissionArguments(mode)} resume${modelArgument(modelName)} ${requireCodexSessionId(sessionId)}`;

/** Forks a Codex session into the target project. */
export const codexForkCommand = (
  sessionId: string,
  targetProjectRoot: string,
  modelName?: string,
  mode: CodexPermissionMode = 'restore',
): string =>
  `codex${codexPermissionArguments(mode)} fork --cd ${shellQuote(targetProjectRoot)}${modelArgument(modelName)} ${requireCodexSessionId(sessionId)}`;

export const codexNewSessionCommand = (
  modelName?: string,
  mode: CodexPermissionMode = 'restore',
): string => `codex${codexPermissionArguments(mode)}${modelArgument(modelName)}`;

export const claudeResumeCommand = (
  sessionId: string,
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => `${claudePrefix(modelName, mode)} --resume ${requireClaudeSessionId(sessionId)}`;

/** Forks a Claude session; Claude gives the fork a new session ID. */
export const claudeForkCommand = (
  sessionId: string,
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => `${claudeResumeCommand(sessionId, modelName, mode)} --fork-session`;

/** Continue the most recent Claude session in the working directory. */
export const claudeContinueCommand = (
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => `${claudePrefix(modelName, mode)} --continue`;

/** Claude's own interactive session picker. */
export const claudeSessionPickerCommand = (
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => `${claudePrefix(modelName, mode)} --resume`;

/** Resumes a session started with `claude -n <name>`. */
export const claudeNamedSessionCommand = (
  name: string,
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => `${claudePrefix(modelName, mode)} --resume ${shellQuote(name.trim())}`;

export const claudeNewSessionCommand = (
  modelName?: string,
  mode: ClaudePermissionMode = 'restore',
): string => claudePrefix(modelName, mode);
