import path from 'node:path';
import { memoryExcerpts } from '../../memory/memoryPreview';
import {
  type AgentMemory,
  MEMORY_PROVIDER_NAMES,
  type MemoryDiscoveryResult,
  type MemoryProvider,
} from '../../memory/models';
import type {
  MemoryExplorerViewModel,
  MemoryFilters,
  MemoryPreviewViewModel,
  ProjectFilter,
  ProviderFilter,
  ScopeFilter,
} from './protocol';

const PROVIDERS: readonly ProviderFilter[] = ['all', 'codex', 'claude'];
const PROJECTS: readonly ProjectFilter[] = ['all', 'current', 'other', 'unknown'];
const SCOPES: readonly ScopeFilter[] = ['all', 'project', 'global', 'unknown'];
const MAX_QUERY_LENGTH = 200;

export const defaultFilters = (provider: MemoryProvider): MemoryFilters => ({
  query: '',
  provider,
  project: 'all',
  scope: 'all',
});

/** Filters arrive from the webview and are untrusted: unknown values fall back to "all". */
export const sanitizeFilters = (filters: Partial<MemoryFilters> | undefined): MemoryFilters => {
  const pick = <T extends string>(allowed: readonly T[], value: unknown): T =>
    allowed.includes(value as T) ? (value as T) : (allowed[0] as T);
  return {
    query: typeof filters?.query === 'string' ? filters.query.slice(0, MAX_QUERY_LENGTH) : '',
    provider: pick(PROVIDERS, filters?.provider),
    project: pick(PROJECTS, filters?.project),
    scope: pick(SCOPES, filters?.scope),
  };
};

const isCurrent = (memory: AgentMemory, currentProject: string | undefined): boolean =>
  memory.projectPath !== undefined &&
  currentProject !== undefined &&
  path.resolve(memory.projectPath) === path.resolve(currentProject);

const matchesProject = (
  memory: AgentMemory,
  filter: ProjectFilter,
  currentProject: string | undefined,
): boolean => {
  switch (filter) {
    case 'current':
      return isCurrent(memory, currentProject);
    case 'other':
      return memory.projectName !== undefined && !isCurrent(memory, currentProject);
    case 'unknown':
      return memory.projectName === undefined;
    case 'all':
      return true;
  }
};

export const filterMemories = (
  memories: readonly AgentMemory[],
  filters: MemoryFilters,
  currentProject: string | undefined,
): readonly AgentMemory[] => {
  const query = filters.query.trim().toLowerCase();
  return memories.filter(
    (memory) =>
      (filters.provider === 'all' || memory.provider === filters.provider) &&
      (filters.scope === 'all' || memory.scope === filters.scope) &&
      matchesProject(memory, filters.project, currentProject) &&
      (!query ||
        [
          memory.name,
          memory.kind,
          memory.content,
          memory.source,
          memory.projectName ?? '',
          MEMORY_PROVIDER_NAMES[memory.provider],
        ].some((value) => value.toLowerCase().includes(query))),
  );
};

const pad = (value: number) => String(value).padStart(2, '0');
const formatModified = (ms: number | undefined): string => {
  if (ms === undefined) return '—';
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const SCOPE_LABELS = { project: 'Project', global: 'Global', unknown: 'Unknown' } as const;

/** Shows the home folder as `~` so complete local paths stay out of the panel. */
const displayPath = (source: string, userHome: string): string =>
  source.startsWith(userHome + path.sep) ? `~${source.slice(userHome.length)}` : source;

const previewFor = (
  memory: AgentMemory | undefined,
  query: string,
  removedExternally: boolean,
  userHome: string,
): MemoryPreviewViewModel => {
  if (memory === undefined) {
    return {
      title: removedExternally ? 'Memory removed externally' : 'No matching memories',
      details: [],
      excerpts: [],
    };
  }
  const excerpts = memoryExcerpts(memory.content, query);
  return {
    title: `Saved guidance · ${memory.kind}`,
    kind: memory.kind,
    source: displayPath(memory.source, userHome),
    details: [
      MEMORY_PROVIDER_NAMES[memory.provider],
      memory.association === 'inferred' ? 'Matched to this project' : undefined,
      memory.storageVersion,
      memory.providerModified ? `Modified ${memory.providerModified}` : undefined,
    ].filter((detail): detail is string => detail !== undefined),
    excerpts,
    emptyText: excerpts.length ? undefined : 'Open Source to inspect this memory.',
  };
};

const statusFor = (result: MemoryDiscoveryResult): string => {
  if (result.warnings.length) {
    const more = result.warnings.length > 1 ? ` (+${result.warnings.length - 1} more)` : '';
    return `${result.warnings[0]}${more}`;
  }
  if (!result.memories.length) return 'No recognized local memories were found.';
  const count = result.memories.length;
  return `${count} local memor${count === 1 ? 'y' : 'ies'} found. Read-only.`;
};

export interface MemoryExplorerInput {
  readonly result: MemoryDiscoveryResult;
  readonly filters: MemoryFilters;
  readonly currentProject?: string;
  readonly selectedId?: string;
  /** The previously selected memory disappeared in a refresh. */
  readonly removedExternally?: boolean;
  readonly userHome: string;
}

export const toMemoryExplorerViewModel = (input: MemoryExplorerInput): MemoryExplorerViewModel => {
  const visible = filterMemories(input.result.memories, input.filters, input.currentProject);
  const selected =
    visible.find((memory) => memory.id === input.selectedId) ??
    (input.removedExternally ? undefined : visible[0]);
  return {
    filters: input.filters,
    rows: visible.map((memory) => ({
      id: memory.id,
      agent: MEMORY_PROVIDER_NAMES[memory.provider],
      name: memory.name,
      project: memory.projectName ?? '—',
      scope: SCOPE_LABELS[memory.scope],
      modified: formatModified(memory.lastModifiedMs),
    })),
    selectedId: selected?.id,
    preview: previewFor(
      selected,
      input.filters.query,
      input.removedExternally === true && selected === undefined,
      input.userHome,
    ),
    status: statusFor(input.result),
    warnings: input.result.warnings,
  };
};
