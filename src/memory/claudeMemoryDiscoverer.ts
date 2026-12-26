import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentMemory, MemoryDiscoveryResult } from './models';
import { errorText, readMemorySource } from './memorySourceReader';

const UNSAFE_PATH_CHARACTERS = /[^A-Za-z0-9_-]/g;

/** Claude Code names a project's folder after its path with every other character as `-`. */
export const encodeClaudeProjectPath = (projectPath: string): string =>
  projectPath.replace(UNSAFE_PATH_CHARACTERS, '-');

const exists = async (target: string) => fs.lstat(target).catch(() => undefined);

const readText = (file: string) => fs.readFile(file, 'utf8').catch(() => undefined);

const resolveFrom = (base: string, reference: string) =>
  path.isAbsolute(reference) ? path.normalize(reference) : path.resolve(base, reference);

/**
 * The key Claude uses for a project's memory: the repository root, or for a git worktree
 * the main repository, so every worktree shares one memory folder.
 */
export const claudeRepositoryKey = async (projectPath: string): Promise<string | undefined> => {
  let cursor: string | undefined = path.resolve(projectPath);
  while (cursor !== undefined) {
    const gitEntry = path.join(cursor, '.git');
    const stat = await exists(gitEntry);
    if (stat?.isDirectory()) return encodeClaudeProjectPath(await fs.realpath(cursor));
    if (stat?.isFile()) {
      const reference = (await readText(gitEntry))
        ?.split(/\r?\n/)[0]
        ?.replace(/^gitdir:/, '')
        .trim();
      if (!reference) return encodeClaudeProjectPath(await fs.realpath(cursor));
      const worktreeGitDir = resolveFrom(cursor, reference);
      const commonReference = (await readText(path.join(worktreeGitDir, 'commondir')))?.trim();
      const commonDir = commonReference
        ? resolveFrom(worktreeGitDir, commonReference)
        : worktreeGitDir;
      const real = await fs.realpath(commonDir).catch(() => undefined);
      return real ? encodeClaudeProjectPath(path.dirname(real)) : undefined;
    }
    const parent = path.dirname(cursor);
    cursor = parent === cursor ? undefined : parent;
  }
  const real = await fs.realpath(projectPath).catch(() => undefined);
  return real ? encodeClaudeProjectPath(real) : undefined;
};

/** `key: value` pairs from leading YAML front matter, quotes removed. */
export const memoryFrontMatter = (content: string): ReadonlyMap<string, string> => {
  if (!content.startsWith('---')) return new Map();
  const end = content.indexOf('\n---', 3);
  if (end < 0) return new Map();
  return new Map(
    content
      .slice(3, end)
      .split(/\r?\n/)
      .map((line) => [line.indexOf(':'), line] as const)
      .filter(([separator]) => separator > 0)
      .map(([separator, line]) => [
        line.slice(0, separator).trim(),
        line
          .slice(separator + 1)
          .trim()
          .replace(/^["']|["']$/g, ''),
      ]),
  );
};

const heading = (content: string): string | undefined =>
  content
    .split(/\r?\n/)
    .find((line) => line.startsWith('# '))
    ?.slice(2)
    .trim() || undefined;

/** `autoMemoryDirectory` from Claude's user and project settings, when it is a real directory. */
const configuredMemoryRoots = async (
  claudeHome: string,
  project: string | undefined,
  warnings: string[],
  userHome: string,
): Promise<string[]> => {
  const settingsFiles = [
    path.join(claudeHome, 'settings.json'),
    ...(project
      ? [
          path.join(project, '.claude', 'settings.json'),
          path.join(project, '.claude', 'settings.local.json'),
        ]
      : []),
  ];
  const roots = await Promise.all(
    settingsFiles.map(async (settingsFile) => {
      const text = await readText(settingsFile);
      if (text === undefined) return undefined;
      try {
        const value = (JSON.parse(text) as { autoMemoryDirectory?: unknown }).autoMemoryDirectory;
        if (typeof value !== 'string') return undefined;
        const resolved = value.startsWith('~/')
          ? path.join(userHome, value.slice(2))
          : path.isAbsolute(value)
            ? path.normalize(value)
            : undefined;
        if (resolved === undefined) return undefined;
        if ((await fs.lstat(resolved)).isSymbolicLink()) {
          throw new Error('Custom memory directory is a symbolic link.');
        }
        const canonical = await fs.realpath(resolved);
        return (await fs.stat(canonical)).isDirectory() ? canonical : undefined;
      } catch {
        warnings.push(
          `Could not resolve Claude custom memory directory from ${path.basename(settingsFile)}.`,
        );
        return undefined;
      }
    }),
  );
  return [...new Set(roots.filter((root): root is string => root !== undefined))];
};

/**
 * Claude Code keeps per-project memories in `<claude home>/projects/<key>/memory/*.md`, and
 * optionally in a configured `autoMemoryDirectory`. The current project is recognized by
 * its repository key or its own encoded path.
 */
export const discoverClaudeMemories = async (
  claudeHome: string,
  currentProject?: string,
  userHome = os.homedir(),
): Promise<MemoryDiscoveryResult> => {
  const warnings: string[] = [];
  const projectsRoot = path.join(claudeHome, 'projects');
  const projectsStat = await exists(projectsRoot);
  if (!projectsStat?.isDirectory()) {
    warnings.push(
      'Claude project memory storage has not been created under the configured Claude home.',
    );
  }
  const currentKeys = currentProject
    ? new Set(
        [
          await claudeRepositoryKey(currentProject),
          encodeClaudeProjectPath(path.resolve(currentProject)),
        ].filter((key): key is string => key !== undefined),
      )
    : new Set<string>();

  const readRoot = async (
    memoryRoot: string,
    projectLabel: string | undefined,
    custom: boolean,
  ): Promise<AgentMemory[]> => {
    const entries = await fs.readdir(memoryRoot, { withFileTypes: true }).catch(() => []);
    const memories = await Promise.all(
      entries
        .filter((entry) => entry.name.toLowerCase().endsWith('.md'))
        .map(async (entry): Promise<AgentMemory | undefined> => {
          const source = path.join(memoryRoot, entry.name);
          try {
            const [content, stat] = await Promise.all([
              readMemorySource(source, memoryRoot),
              fs.stat(source),
            ]);
            const metadata = memoryFrontMatter(content);
            const current = !custom && projectLabel !== undefined && currentKeys.has(projectLabel);
            return {
              id: `claude:${path.resolve(source)}`,
              provider: 'claude',
              name: heading(content) ?? entry.name.replace(/\.md$/i, ''),
              kind:
                entry.name === 'MEMORY.md'
                  ? 'Memory index'
                  : (metadata.get('type') ?? metadata.get('metadata.type') ?? 'Topic memory'),
              scope: custom ? 'unknown' : 'project',
              projectName: custom
                ? undefined
                : current && currentProject
                  ? path.basename(currentProject)
                  : projectLabel,
              projectPath: current ? currentProject : undefined,
              association: current ? 'inferred' : 'unknown',
              source,
              lastModifiedMs: stat.mtimeMs,
              providerModified: metadata.get('modified'),
              storageVersion: custom ? 'Configured custom memory directory' : undefined,
              content,
            };
          } catch (error) {
            warnings.push(`Could not read Claude memory ${entry.name}: ${errorText(error)}`);
            return undefined;
          }
        }),
    );
    return memories.filter((memory): memory is AgentMemory => memory !== undefined);
  };

  const projectMemories =
    projectsStat?.isDirectory() && !projectsStat.isSymbolicLink()
      ? (
          await Promise.all(
            (await fs.readdir(projectsRoot, { withFileTypes: true }).catch(() => []))
              .filter((entry) => entry.isDirectory())
              .map(async (entry) => {
                const memoryRoot = path.join(projectsRoot, entry.name, 'memory');
                const stat = await exists(memoryRoot);
                return stat?.isDirectory() && !stat.isSymbolicLink()
                  ? readRoot(memoryRoot, entry.name, false)
                  : [];
              }),
          )
        ).flat()
      : [];
  const customRoots = await configuredMemoryRoots(claudeHome, currentProject, warnings, userHome);
  const customMemories = (
    await Promise.all(customRoots.map((root) => readRoot(root, undefined, true)))
  ).flat();

  const unique = [...projectMemories, ...customMemories].filter(
    (memory, index, all) => all.findIndex((other) => other.id === memory.id) === index,
  );
  return {
    memories: unique.sort((left, right) =>
      left.name.toLowerCase().localeCompare(right.name.toLowerCase()),
    ),
    warnings: [...new Set(warnings)],
  };
};
