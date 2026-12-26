export type MemoryProvider = 'codex' | 'claude';
export type MemoryScope = 'project' | 'global' | 'unknown';
export type AssociationConfidence = 'exact' | 'inferred' | 'unknown';

export const MEMORY_PROVIDER_NAMES: Readonly<Record<MemoryProvider, string>> = {
  codex: 'Codex',
  claude: 'Claude Code',
};

/** One saved agent memory, read from the agent's own local store. */
export interface AgentMemory {
  readonly id: string;
  readonly provider: MemoryProvider;
  readonly name: string;
  readonly kind: string;
  readonly scope: MemoryScope;
  readonly projectName?: string;
  readonly projectPath?: string;
  readonly association: AssociationConfidence;
  readonly source: string;
  readonly lastModifiedMs?: number;
  readonly providerModified?: string;
  readonly storageVersion?: string;
  readonly content: string;
}

export interface MemoryDiscoveryResult {
  readonly memories: readonly AgentMemory[];
  readonly warnings: readonly string[];
}
