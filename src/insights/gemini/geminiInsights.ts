import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { RawEvent } from '../models/codexEvent';
import type { SessionFile } from '../models/session';
import type { InsightsSettings } from '../models/settings';
import type { TokenUsage } from '../models/tokenUsage';
import { asNumber, asObject, asString } from '../parser/jsonlParser';
import { resolveHomePath } from '../session/codexSessionScanner';

export interface GeminiSessionFile extends SessionFile {
  readonly projectRoot: string;
}

export const scanGeminiSessions = async (
  settings: InsightsSettings,
): Promise<{ files: readonly GeminiSessionFile[]; warnings: readonly string[] }> => {
  const tmp = path.join(resolveHomePath(settings.geminiHomePath), 'tmp');
  let projects;
  try {
    projects = await fs.readdir(tmp, { withFileTypes: true });
  } catch {
    return { files: [], warnings: [`Gemini session folder does not exist: ${tmp}`] };
  }
  const files = (
    await Promise.all(
      projects
        .filter((entry) => entry.isDirectory())
        .map(async (entry) => {
          const directory = path.join(tmp, entry.name);
          try {
            const projectRoot = path.resolve(
              (await fs.readFile(path.join(directory, '.project_root'), 'utf8')).trim(),
            );
            const chats = await fs.readdir(path.join(directory, 'chats'), { withFileTypes: true });
            return Promise.all(
              chats
                .filter(
                  (chat) =>
                    chat.isFile() &&
                    chat.name.startsWith('session-') &&
                    chat.name.endsWith('.jsonl'),
                )
                .map(async (chat) => {
                  const file = path.join(directory, 'chats', chat.name);
                  const stat = await fs.stat(file);
                  return {
                    path: file,
                    fileName: chat.name,
                    lastModifiedMs: stat.mtimeMs,
                    sizeBytes: stat.size,
                    projectRoot,
                  };
                }),
            );
          } catch {
            return [];
          }
        }),
    )
  ).flat();
  return {
    files: files
      .sort((a, b) => b.lastModifiedMs - a.lastModifiedMs)
      .slice(0, settings.maxSessionsToScan),
    warnings: [],
  };
};

export const extractGeminiUsage = (events: readonly RawEvent[]): TokenUsage | undefined => {
  const responses = events
    .map(({ payload }) =>
      payload?.type === 'gemini' && asString(payload.id) && asObject(payload.tokens)
        ? { id: asString(payload.id)!, tokens: asObject(payload.tokens)! }
        : undefined,
    )
    .filter((item): item is { id: string; tokens: Record<string, unknown> } => item !== undefined)
    .filter((item, index, items) => items.findIndex(({ id }) => id === item.id) === index);
  if (!responses.length) return undefined;
  const sum = (key: string) =>
    responses.reduce((total, response) => total + (asNumber(response.tokens[key]) ?? 0), 0);
  return {
    inputTokens: sum('input'),
    outputTokens: sum('output'),
    cachedInputTokens: sum('cached'),
    reasoningOutputTokens: sum('thoughts'),
    toolTokens: sum('tool'),
    totalTokens: sum('total'),
    turnCount: responses.length,
    rawEvidence: { distinctGeminiResponses: responses.length },
  };
};

const toolCalls = (events: readonly RawEvent[]) =>
  events.flatMap(({ payload }) =>
    Array.isArray(payload?.toolCalls) ? payload.toolCalls.map(asObject).filter(Boolean) : [],
  );

export const geminiSkillData = (events: readonly RawEvent[], skills: readonly string[]) => {
  const recorded = toolCalls(events)
    .filter((tool) => tool?.name === 'activate_skill')
    .map((tool) => asString(asObject(tool?.args)?.name))
    .filter((name): name is string => name !== undefined);
  const searchable = events
    .map(({ rawText }) => rawText)
    .join('\n')
    .toLowerCase();
  const matched = skills.filter((skill) =>
    recorded.length
      ? recorded.some((name) => name.toLowerCase() === skill.toLowerCase())
      : searchable.includes(`.gemini/skills/${skill.toLowerCase()}`) ||
        searchable.includes(`skill: ${skill.toLowerCase()}`),
  );
  const command = events.find(
    ({ payload }) => payload?.type === 'user' && typeof payload.content === 'string',
  )?.payload?.content as string | undefined;
  return { recorded, matched, command };
};

export const geminiActivity = (events: readonly RawEvent[]) => {
  const tools = toolCalls(events);
  const searchNames = new Set(['grep_search', 'google_web_search', 'search_file_content']);
  return {
    toolCallCount: tools.length,
    searchCount: tools.filter((tool) => searchNames.has(String(tool?.name).toLowerCase())).length,
  };
};
