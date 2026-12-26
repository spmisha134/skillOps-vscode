const pretty = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

type JsonObject = Record<string, unknown>;

const parseObject = (source: string): JsonObject => {
  if (!source.trim()) return {};
  const parsed: unknown = JSON.parse(source);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('The settings file is not a JSON object.');
  }
  return parsed as JsonObject;
};

const objectAt = (root: JsonObject, key: string): JsonObject => {
  const value = root[key];
  if (value === undefined) return {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`"${key}" in the settings file is not an object.`);
  }
  return value as JsonObject;
};

/** Adds entries to Claude's `permissions.<list>` without duplicates, keeping everything else. */
export const addClaudePermissions = (
  source: string,
  list: 'allow' | 'deny',
  entries: readonly string[],
): string => {
  const root = parseObject(source);
  const permissions = objectAt(root, 'permissions');
  const current = permissions[list] ?? [];
  if (!Array.isArray(current)) throw new Error(`"permissions.${list}" is not a list.`);
  const missing = entries.filter((entry) => !current.includes(entry));
  if (!missing.length && source.trim()) return source;
  return pretty({ ...root, permissions: { ...permissions, [list]: [...current, ...missing] } });
};

/** Appends entries under a SkillOps header, skipping ones already present. */
export const appendEntries = (
  source: string,
  header: string,
  entries: readonly string[],
): string => {
  const missing = entries.filter((entry) => !source.includes(entry));
  if (!missing.length) return source;
  const prefix = source.trim() ? `${source.trimEnd()}\n\n` : '';
  return `${prefix}# ${header}\n${missing.join('\n')}\n`;
};

export const tomlString = (value: string): string =>
  `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** Sets the top-level `model` key in a TOML file, before any table. */
export const setTomlModel = (source: string, value: string): string => {
  const line = /^\s*model\s*=.*$/i;
  let topLevel = true;
  let replaced = false;
  const lines = source.split('\n').map((current) => {
    if (current.trimStart().startsWith('[')) topLevel = false;
    if (topLevel && line.test(current)) {
      replaced = true;
      return `model = ${tomlString(value)}`;
    }
    return current;
  });
  const result = replaced ? lines : [`model = ${tomlString(value)}`, ...lines];
  return `${result.join('\n').trimEnd()}\n`;
};

/** Sets `model` (Claude) or `model.name` (Gemini) in a JSON settings file. */
export const setJsonModel = (source: string, value: string, gemini: boolean): string => {
  const root = parseObject(source);
  return gemini
    ? pretty({ ...root, model: { ...objectAt(root, 'model'), name: value } })
    : pretty({ ...root, model: value });
};
