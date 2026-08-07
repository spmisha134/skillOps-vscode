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

const assistantCalls = (events: readonly RawEvent[]) =>
  events
    .map(({ payload }) => {
      if (payload?.type !== 'assistant') return undefined;
      const message = asObject(payload.message);
      const usage = asObject(message?.usage);
      const id = asString(message?.id);
      return id && usage ? { id, usage } : undefined;
    })
    .filter((call): call is { id: string; usage: Record<string, unknown> } => call !== undefined)
    .filter((call, index, calls) => calls.findIndex(({ id }) => id === call.id) === index);

export const extractClaudeUsage = (events: readonly RawEvent[]): TokenUsage | undefined => {
  const calls = assistantCalls(events);
  if (!calls.length) return undefined;
  const sum = (key: string) =>
    calls.reduce((total, call) => total + (asNumber(call.usage[key]) ?? 0), 0);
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
    rawEvidence: { distinctAssistantCalls: calls.length },
  };
};

const userText = (event: RawEvent): string | undefined => {
  if (
    event.payload?.type !== 'user' ||
    event.payload.isMeta === true ||
    event.payload.isSidechain === true
  )
    return undefined;
  const content = asObject(event.payload.message)?.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return undefined;
  return content
    .map(asObject)
    .filter((block) => block?.type === 'text')
    .map((block) => asString(block?.text) ?? '')
    .join('\n');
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
