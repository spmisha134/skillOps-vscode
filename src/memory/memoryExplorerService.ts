import { resolveHomePath } from '../insights/session/codexSessionScanner';
import { discoverClaudeMemories } from './claudeMemoryDiscoverer';
import { discoverCodexMemories } from './codexMemoryDiscoverer';
import type { MemoryDiscoveryResult } from './models';
import { errorText } from './memorySourceReader';

export interface MemoryHomes {
  readonly codexHome: string;
  readonly claudeHome: string;
}

/** Reads every provider's memories; one provider failing never hides the others. */
export const discoverMemories = async (
  homes: MemoryHomes,
  currentProject?: string,
): Promise<MemoryDiscoveryResult> => {
  const results = await Promise.all(
    [
      () => discoverCodexMemories(resolveHomePath(homes.codexHome), currentProject),
      () => discoverClaudeMemories(resolveHomePath(homes.claudeHome), currentProject),
    ].map((discover) =>
      discover().catch((error: unknown): MemoryDiscoveryResult => ({
        memories: [],
        warnings: [`A memory provider could not be scanned: ${errorText(error)}`],
      })),
    ),
  );
  return {
    memories: results.flatMap((result) => result.memories),
    warnings: [...new Set(results.flatMap((result) => result.warnings))],
  };
};
