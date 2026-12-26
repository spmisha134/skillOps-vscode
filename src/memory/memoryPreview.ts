const FRONT_MATTER = /^---[^\S\r\n]*\r?\n[\s\S]*?\r?\n---[^\S\r\n]*(?:\r?\n|$)/;
const MARKDOWN_LINK = /!?\[([^\]]+)]\([^)]+\)/g;
const HEADING = /^#{1,6}\s+/;
const LIST_MARKER = /^(?:[-*+] |\d+\. )/;
const STORAGE_METADATA =
  /^(?:rollout_(?:summary_)?file|rollout_path|source_path|thread_id|session_id|updated_at|recorded_at|cwd|git_branch)\s*[:=]/i;
const MAX_EXCERPTS = 6;
const MAX_LINE_LENGTH = 220;

export interface MemoryExcerpt {
  readonly topic: string;
  readonly guidance: string;
}

const plainText = (markdown: string): string => {
  const text = markdown
    .replace(MARKDOWN_LINK, '$1')
    .replaceAll('`', '')
    .replaceAll('**', '')
    .trim();
  return text.length > MAX_LINE_LENGTH ? `${text.slice(0, MAX_LINE_LENGTH).trimEnd()}…` : text;
};

/**
 * Short excerpts of saved guidance, without code, links, or storage metadata, as in the
 * IntelliJ plugin. With a query, excerpts that match it are preferred.
 */
export const memoryExcerpts = (content: string, query = ''): readonly MemoryExcerpt[] => {
  const search = query.trim().toLowerCase();
  const excerpts: MemoryExcerpt[] = [];
  const matches: MemoryExcerpt[] = [];
  let fence: string | undefined;
  let topic = '';
  for (const rawLine of content.replace(FRONT_MATTER, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('```') || line.startsWith('~~~')) {
      const marker = line.charAt(0);
      fence = fence === undefined ? marker : fence === marker ? undefined : fence;
      continue;
    }
    if (fence !== undefined || !line) continue;
    const text = line.replace(LIST_MARKER, '');
    if (STORAGE_METADATA.test(text) || text === '---') continue;
    if (HEADING.test(text)) {
      topic = plainText(text.replace(HEADING, ''));
      continue;
    }
    const guidance = plainText(text);
    if (!guidance) continue;
    const entry = { topic, guidance };
    if (excerpts.length < MAX_EXCERPTS) excerpts.push(entry);
    if (
      search &&
      (topic.toLowerCase().includes(search) || guidance.toLowerCase().includes(search))
    ) {
      matches.push(entry);
    }
    if (matches.length === MAX_EXCERPTS || (!search && excerpts.length === MAX_EXCERPTS)) break;
  }
  return matches.length ? matches : excerpts;
};
