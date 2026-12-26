export const scope = 'memoryExplorer' as const;

export type ProviderFilter = 'all' | 'codex' | 'claude';
export type ProjectFilter = 'all' | 'current' | 'other' | 'unknown';
export type ScopeFilter = 'all' | 'project' | 'global' | 'unknown';

export interface MemoryFilters {
  readonly query: string;
  readonly provider: ProviderFilter;
  readonly project: ProjectFilter;
  readonly scope: ScopeFilter;
}

export interface MemoryRowViewModel {
  readonly id: string;
  readonly agent: string;
  readonly name: string;
  readonly project: string;
  readonly scope: string;
  readonly modified: string;
}

export interface MemoryPreviewViewModel {
  readonly title: string;
  readonly kind?: string;
  readonly source?: string;
  readonly details: readonly string[];
  readonly excerpts: readonly { readonly topic: string; readonly guidance: string }[];
  readonly emptyText?: string;
}

export interface MemoryExplorerViewModel {
  readonly filters: MemoryFilters;
  readonly rows: readonly MemoryRowViewModel[];
  readonly selectedId?: string;
  readonly preview: MemoryPreviewViewModel;
  readonly status: string;
  readonly warnings: readonly string[];
}

export const MEMORY_EXPLORER_MESSAGE = {
  ready: `${scope}/ready`,
  refresh: `${scope}/refresh`,
  filter: `${scope}/filter`,
  select: `${scope}/select`,
  openSource: `${scope}/openSource`,
  loading: `${scope}/loading`,
  state: `${scope}/state`,
  error: `${scope}/error`,
} as const;

export type MemoryExplorerWebviewMessage =
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.ready }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.refresh }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.filter; readonly filters: MemoryFilters }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.select; readonly id: string }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.openSource; readonly id: string };

export type MemoryExplorerExtensionMessage =
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.loading }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.state; readonly value: MemoryExplorerViewModel }
  | { readonly type: typeof MEMORY_EXPLORER_MESSAGE.error; readonly message: string };
