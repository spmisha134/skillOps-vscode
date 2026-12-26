import type { RawEvent } from '../insights/models/codexEvent';
import { asObject, asString } from '../insights/parser/jsonlParser';
import { SESSION_EVENTS } from './constants';

const WHITESPACE = /\s+/g;
const IMAGE_PLACEHOLDER = /<image\b[^>]*>\s*<\/image>|\[Image #\d+]/gi;
/** Messages Codex adds to the conversation itself, not written by the person. */
const INJECTED_PREFIXES = ['<turn_aborted', '<skill>', '<codex_internal_context'] as const;
const INSTRUCTION_PREFIXES = [
  '# agents.md instructions',
  '# claude.md instructions',
  '# gemini.md instructions',
] as const;

const normalize = (value: string): string => value.replace(WHITESPACE, ' ').trim();

/** A Codex `user_message` event's text. */
export const codexUserMessage = (event: RawEvent): string | undefined => {
  const payload = asObject(event.payload?.payload);
  if (payload?.type !== SESSION_EVENTS.userMessage) return undefined;
  const message = asString(payload.message);
  return message ? normalize(message) || undefined : undefined;
};

/** The text of a user `response_item` message. */
export const codexResponseItemPrompt = (event: RawEvent): string | undefined => {
  const payload = asObject(event.payload?.payload);
  if (
    event.type !== SESSION_EVENTS.responseItem ||
    payload?.type !== SESSION_EVENTS.message ||
    payload.role !== SESSION_EVENTS.userRole ||
    !Array.isArray(payload.content)
  ) {
    return undefined;
  }
  const text = payload.content
    .map(asObject)
    .map((block) => asString(block?.text) ?? asString(block?.input_text))
    .filter((value): value is string => value !== undefined)
    .join(' ');
  return normalize(text) || undefined;
};

/** Repository instructions, environment context, and Codex's own notices. */
export const isInjectedContext = (prompt: string): boolean => {
  const normalized = prompt.trim().toLowerCase();
  return (
    INJECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix)) ||
    INSTRUCTION_PREFIXES.some((prefix) => normalized.startsWith(prefix)) ||
    normalized.includes('<environment_context>') ||
    normalized.includes('<developer_instructions>')
  );
};

/** The prompt as the person wrote it, or undefined when Codex itself injected it. */
export const meaningfulPrompt = (prompt: string): string | undefined => {
  if (isInjectedContext(prompt)) return undefined;
  return normalize(prompt.replace(IMAGE_PLACEHOLDER, ' ')) || undefined;
};

/** Every meaningful prompt in recorded order, without duplicates. */
export const codexPrompts = (events: readonly RawEvent[]): string[] =>
  events
    .map((event) => codexUserMessage(event) ?? codexResponseItemPrompt(event))
    .filter((prompt): prompt is string => prompt !== undefined)
    .map(meaningfulPrompt)
    .filter((prompt): prompt is string => prompt !== undefined)
    .filter((prompt, index, prompts) => prompts.indexOf(prompt) === index);
