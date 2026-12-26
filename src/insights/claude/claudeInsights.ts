import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { RawEvent } from '../models/codexEvent';
import type { SessionFile } from '../models/session';
import type { InsightsSettings } from '../models/settings';
import type { TokenUsage } from '../models/tokenUsage';
import { asNumber, asObject, asString } from '../parser/jsonlParser';
import { resolveHomePath } from '../session/codexSessionScanner';

const walk = async (directory: string): Promise<string[]> => {
  try {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    return (
      await Promise.all(
        entries.map((entry) => {
          const target = path.join(directory, entry.name);
          return entry.isDirectory() ? walk(target) : Promise.resolve([target]);
        }),
      )
    ).flat();
  } catch {
    return [];
  }
};

const isMainTranscript = (file: string): boolean => {
  const name = path.basename(file);
  return (
    name.endsWith('.jsonl') &&
    !name.startsWith('agent-') &&
    !name.endsWith('.cost.jsonl') &&
    !name.endsWith('.turn-boundaries.jsonl') &&
    name !== 'cost-log.jsonl' &&
    path.basename(path.dirname(file)) !== 'subagents'
  );
};

export const scanClaudeSessions = async (
  settings: InsightsSettings,
): Promise<{ files: readonly SessionFile[]; warnings: readonly string[] }> => {
  const projects = path.join(resolveHomePath(settings.claudeHomePath), 'projects');
  const files = (await walk(projects)).filter(isMainTranscript);
  if (!files.length) {
    return {
      files: [],
      warnings: [`Claude projects folder does not exist or is empty: ${projects}`],
    };
  }
  const inspected = await Promise.all(
    files.map(async (file) => {
      const stat = await fs.stat(file);
      return {
        path: path.resolve(file),
        fileName: path.basename(file),
        lastModifiedMs: stat.mtimeMs,
        sizeBytes: stat.size,
      };
    }),
  );
  return {
    files: inspected
      .sort((left, right) => right.lastModifiedMs - left.lastModifiedMs)
      .slice(0, settings.maxSessionsToScan),
    warnings: [],
  };
};

export const claudeSubagentFiles = async (sessionPath: string): Promise<string[]> => {
  const directory = path.dirname(sessionPath);
  const id = path.basename(sessionPath, '.jsonl');
  const nested = (await walk(path.join(directory, id, 'subagents'))).filter(
    (file) => path.basename(file).startsWith('agent-') && file.endsWith('.jsonl'),
  );
  const candidates = (await fs.readdir(directory, { withFileTypes: true }))
    .filter(
      (entry) => entry.isFile() && entry.name.startsWith('agent-') && entry.name.endsWith('.jsonl'),
    )
    .map((entry) => path.join(directory, entry.name));
  const matches = await Promise.all(
    candidates.map(async (file) => {
      try {
        return (await fs.readFile(file, 'utf8')).includes(`"sessionId":"${id}"`) ? file : undefined;
      } catch {
        return undefined;
      }
    }),
  );
  return [...new Set([...nested, ...matches.filter((file): file is string => file !== undefined)])];
};

export const claudeBelongsToProject = (
  events: readonly RawEvent[],
  projectRoot: string,
): boolean | undefined => {
  const roots = events.map(({ payload }) => asString(payload?.cwd)).filter(Boolean) as string[];
  return roots.length
    ? roots.some(
        (cwd) =>
          path.resolve(cwd).startsWith(`${path.resolve(projectRoot)}${path.sep}`) ||
          path.resolve(cwd) === path.resolve(projectRoot),
      )
    : undefined;
};

interface AssistantCall {
  readonly id: string;
  readonly usage: Record<string, unknown>;
  readonly model?: string;
}

const assistantCalls = (events: readonly RawEvent[]): AssistantCall[] =>
  events
    .map(({ payload }): AssistantCall | undefined => {
      if (payload?.type !== 'assistant') return undefined;
      const message = asObject(payload.message);
      const usage = asObject(message?.usage);
      const id = asString(message?.id);
      return id && usage ? { id, usage, model: asString(message?.model) } : undefined;
    })
    .filter((call): call is AssistantCall => call !== undefined)
    .filter((call, index, calls) => calls.findIndex(({ id }) => id === call.id) === index);

const firstNumberDeep = (events: readonly RawEvent[], keys: readonly string[]) => {
  const search = (value: unknown): number | undefined => {
    const object = asObject(value);
    if (object) {
      for (const [key, child] of Object.entries(object)) {
        if (keys.includes(key)) return asNumber(child);
        const found = search(child);
        if (found !== undefined) return found;
      }
      return undefined;
    }
    return Array.isArray(value)
      ? value.map(search).find((found) => found !== undefined)
      : undefined;
  };
  return events.map((event) => search(event.payload)).find((found) => found !== undefined);
};

/**
 * Sums usage over distinct assistant calls. Claude records no context snapshot, so the
 * latest assistant call stands in for it.
 */
export const extractClaudeUsage = (events: readonly RawEvent[]): TokenUsage | undefined => {
  const calls = assistantCalls(events);
  const latest = calls.at(-1);
  if (!latest) return undefined;
  const value = (call: AssistantCall, key: string) => asNumber(call.usage[key]) ?? 0;
  const sum = (key: string) => calls.reduce((total, call) => total + value(call, key), 0);
  const serverTool = (call: AssistantCall, key: string) =>
    asNumber(asObject(call.usage.server_tool_use)?.[key]) ?? 0;
  const serverTotal = (key: string) => {
    const total = calls.reduce((sum, call) => sum + serverTool(call, key), 0);
    return total > 0 ? total : undefined;
  };
  const input = sum('input_tokens');
  const output = sum('output_tokens');
  const cached = sum('cache_read_input_tokens');
  const created = sum('cache_creation_input_tokens');
  return {
    inputTokens: input,
    outputTokens: output,
    cachedInputTokens: cached,
    cacheCreationInputTokens: created,
    totalTokens: input + output + cached + created,
    lastTurnInputTokens: value(latest, 'input_tokens'),
    lastTurnOutputTokens: value(latest, 'output_tokens'),
    lastTurnCachedInputTokens: value(latest, 'cache_read_input_tokens'),
    lastTurnCacheCreationInputTokens: value(latest, 'cache_creation_input_tokens'),
    lastTurnTotalTokens:
      value(latest, 'input_tokens') +
      value(latest, 'output_tokens') +
      value(latest, 'cache_read_input_tokens') +
      value(latest, 'cache_creation_input_tokens'),
    modelName: [...calls].reverse().find((call) => call.model !== undefined)?.model,
    turnCount: calls.length,
    durationMs: firstNumberDeep(events, ['duration_ms', 'durationMs']),
    serverWebSearchRequests: serverTotal('web_search_requests'),
    serverWebFetchRequests: serverTotal('web_fetch_requests'),
    rawEvidence: {
      distinctAssistantCalls: calls.length,
      definition: 'input + output + cache read + cache creation',
    },
  };
};

/** Tags Claude Code and the harness add to user turns; text containing them is not the person's. */
const CONTROL_TAGS = [
  'local-command-caveat',
  'local-command-stdout',
  'local-command-stderr',
  'command-name',
  'command-message',
  'command-args',
  'system-reminder',
  'task-notification',
  'bash-input',
  'bash-stdout',
  'bash-stderr',
] as const;
const SYSTEM_REMINDER = /<system-reminder>[\s\S]*?<\/system-reminder>/gi;
const PASTED_CONTENT_TAG = /<\/?pasted_content\b[^>]*>/gi;

const isSynthetic = (text: string): boolean => {
  const lower = text.toLowerCase();
  return (
    CONTROL_TAGS.some((tag) => lower.includes(`<${tag}`)) ||
    lower.startsWith('[request interrupted by user') ||
    lower.startsWith('this session is being continued from a previous conversation')
  );
};

/** Removes reminders and paste wrappers, keeping the person's own words. */
const cleanBlock = (text: string): string | undefined => {
  const cleaned = text.replace(SYSTEM_REMINDER, '').replace(PASTED_CONTENT_TAG, '').trim();
  return cleaned && !isSynthetic(cleaned) ? cleaned : undefined;
};

const userText = (event: RawEvent): string | undefined => {
  if (
    event.payload?.type !== 'user' ||
    event.payload.isMeta === true ||
    event.payload.isSidechain === true ||
    event.payload.isCompactSummary === true
  )
    return undefined;
  const content = asObject(event.payload.message)?.content;
  const blocks =
    typeof content === 'string'
      ? [content]
      : Array.isArray(content)
        ? content
            .map(asObject)
            .filter((block) => block?.type === 'text')
            .map((block) => asString(block?.text) ?? '')
        : [];
  // Reminders can share a message with the person's own text: drop them, keep the rest.
  const text = blocks
    .map(cleanBlock)
    .filter((block): block is string => block !== undefined)
    .join('\n');
  return text || undefined;
};

/** User-authored transcript text in recorded order, excluding meta and sidechain turns. */
export const claudeUserTexts = (events: readonly RawEvent[]): string[] =>
  events
    .map(userText)
    .filter((text): text is string => text !== undefined && text.trim().length > 0);

export const claudeSkillData = (events: readonly RawEvent[], skills: readonly string[]) => {
  const recorded = events
    .map(({ payload }) => asString(payload?.attributionSkill))
    .filter((value): value is string => value !== undefined)
    .filter(
      (value, index, values) =>
        values.findIndex((item) => item.toLowerCase() === value.toLowerCase()) === index,
    );
  const searchable = events.map(userText).filter(Boolean).join('\n').toLowerCase();
  const matched = skills.filter((skill) =>
    recorded.length
      ? recorded.some((name) => name.toLowerCase() === skill.toLowerCase())
      : searchable.includes(`.claude/skills/${skill.toLowerCase()}`) ||
        searchable.includes(`skill: ${skill.toLowerCase()}`),
  );
  const command = [...events]
    .reverse()
    .map(userText)
    .find((text) => text?.trim())
    ?.trim();
  return { recorded, matched, command };
};

export const claudeActivity = (events: readonly RawEvent[]) => {
  const tools = events.flatMap(({ payload }) => {
    const content = asObject(payload?.message)?.content;
    return Array.isArray(content)
      ? content.map(asObject).filter((item) => item?.type === 'tool_use')
      : [];
  });
  const searchNames = new Set(['grep', 'glob', 'websearch', 'webfetch']);
  return {
    toolCallCount: tools.length,
    searchCount: tools.filter((tool) => searchNames.has(String(tool?.name).toLowerCase())).length,
  };
};
