import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { AgentMemory, MemoryDiscoveryResult } from './models';
import { errorText, readMemorySource } from './memorySourceReader';

const STORES = [
  { directory: 'memories', version: 'v1' },
  { directory: 'memories_v2', version: 'v2' },
] as const;
const RECOGNIZED_FILES = new Set(['MEMORY.md', 'memory_summary.md']);
const MAX_DEPTH = 4;

const isDirectory = async (target: string): Promise<boolean> =>
  (await fs.stat(target).catch(() => undefined))?.isDirectory() ?? false;

/** Recognized memory files up to four levels below `root`; symbolic links are not followed. */
const findSources = async (root: string, depth = 0): Promise<string[]> => {
  if (depth > MAX_DEPTH) return [];
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) return findSources(entryPath, depth + 1);
      return RECOGNIZED_FILES.has(entry.name) ? [entryPath] : [];
    }),
  );
  return nested.flat();
};

const digest = (content: string): string => createHash('sha256').update(content).digest('hex');

/**
 * Codex keeps global memories under `<codex home>/memories` (v1) and `memories_v2` (v2).
 * A memory is associated with the current project only when it mentions the project path.
 * Identical content stored in both versions is shown once, preferring v2.
 */
export const discoverCodexMemories = async (
  codexHome: string,
  currentProject?: string,
): Promise<MemoryDiscoveryResult> => {
  const warnings: string[] = [];
  const canonicalProject = currentProject
    ? await fs.realpath(currentProject).catch(() => undefined)
    : undefined;
  const stores = await Promise.all(
    STORES.map(async ({ directory, version }) => {
      const root = path.join(codexHome, directory);
      if (!(await isDirectory(root))) return { found: false, memories: [] as AgentMemory[] };
      const memories = await Promise.all(
        (await findSources(root)).map(async (source): Promise<AgentMemory | undefined> => {
          try {
            const [content, stat] = await Promise.all([
              readMemorySource(source, root),
              fs.stat(source),
            ]);
            const associated =
              canonicalProject && content.includes(canonicalProject) ? canonicalProject : undefined;
            const isMemory = path.basename(source) === 'MEMORY.md';
            return {
              id: `codex:${version}:${path.resolve(source)}`,
              provider: 'codex',
              name: isMemory ? 'Memory' : 'Memory summary',
              kind: isMemory ? 'Memory document' : 'Provider summary',
              scope: 'global',
              projectName: associated ? path.basename(associated) : undefined,
              projectPath: associated,
              association: associated ? 'inferred' : 'unknown',
              source,
              lastModifiedMs: stat.mtimeMs,
              storageVersion: version,
              content,
            };
          } catch (error) {
            warnings.push(
              `Could not read Codex memory ${path.basename(source)}: ${errorText(error)}`,
            );
            return undefined;
          }
        }),
      );
      return {
        found: true,
        memories: memories.filter((memory): memory is AgentMemory => memory !== undefined),
      };
    }),
  );
  if (!stores.some((store) => store.found)) {
    warnings.push('Codex memory storage has not been created under the effective Codex home.');
  }

  const groups = new Map<string, AgentMemory[]>();
  stores
    .flatMap((store) => store.memories)
    .forEach((memory) => {
      const key = digest(memory.content);
      groups.set(key, [...(groups.get(key) ?? []), memory]);
    });
  const memories = [...groups.values()]
    .map((equivalent) => {
      const preferred =
        equivalent.find((memory) => memory.storageVersion === 'v2') ??
        (equivalent[0] as AgentMemory);
      const versions = [...new Set(equivalent.map((memory) => memory.storageVersion))];
      return versions.length > 1
        ? { ...preferred, storageVersion: `${versions.join(' + ')} (identical content)` }
        : preferred;
    })
    .sort((left, right) => left.name.toLowerCase().localeCompare(right.name.toLowerCase()));
  return { memories, warnings: [...new Set(warnings)] };
};
