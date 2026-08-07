export interface SkillFrontMatter {
  readonly fields: ReadonlyMap<string, string>;
  readonly body: string;
  readonly name: string;
  readonly description: string;
}

const FRONT_MATTER_FENCE = '---\n';

const unquote = (value: string): string =>
  value.length >= 2 &&
  ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ? value.slice(1, -1)
    : value;

const fieldEntry = (line: string): readonly [string, string] | undefined => {
  const separator = line.indexOf(':');
  return separator > 0
    ? [line.slice(0, separator).trim(), line.slice(separator + 1).trim()]
    : undefined;
};

/** Parses `SKILL.md` YAML front matter without interpreting the Markdown body. */
export const parseSkillMarkdown = (content: string): SkillFrontMatter | undefined => {
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized.startsWith(FRONT_MATTER_FENCE)) return undefined;
  const closing = normalized.indexOf('\n---', FRONT_MATTER_FENCE.length);
  if (closing < 0) return undefined;

  const fields = new Map(
    normalized
      .slice(FRONT_MATTER_FENCE.length, closing)
      .split('\n')
      .map(fieldEntry)
      .filter((entry): entry is readonly [string, string] => entry !== undefined),
  );
  return {
    fields,
    body: normalized.slice(closing + 4).replace(/^\n/, ''),
    name: unquote(fields.get('name') ?? ''),
    description: unquote(fields.get('description') ?? ''),
  };
};

/**
 * Re-renders front matter with the target skill name, preserving every other
 * source field and the untouched Markdown body.
 */
export const renderSkillMarkdown = (frontMatter: SkillFrontMatter, targetName: string): string => {
  const fields = new Map(frontMatter.fields).set('name', targetName);
  const rendered = [...fields].map(([key, value]) => `${key}: ${value}`).join('\n');
  return `---\n${rendered}\n---\n${frontMatter.body}`;
};
