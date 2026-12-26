import { promises as fs } from 'node:fs';
import path from 'node:path';
import { resolveHomePath } from '../insights/session/codexSessionScanner';

/** Model aliases accepted by `claude --model`. Any full model name can also be typed. */
export const CLAUDE_MODEL_ALIASES = ['sonnet', 'opus', 'haiku', 'opusplan'] as const;

/** Used when Codex's local model cache is missing, unreadable, or empty. */
export const CODEX_FALLBACK_MODELS = ['gpt-5-codex', 'gpt-5'] as const;

const MODELS_CACHE_FILE = 'models_cache.json';
const LIST_VISIBILITY = 'list';
const MAX_CACHE_BYTES = 5 * 1024 * 1024;

export interface CodexModelCatalog {
  readonly modelNames: readonly string[];
  readonly fromLocalCache: boolean;
  readonly warning?: string;
}

const fallback = (warning?: string): CodexModelCatalog => ({
  modelNames: CODEX_FALLBACK_MODELS,
  fromLocalCache: false,
  warning,
});

const listedSlugs = (root: unknown): string[] => {
  const models = (root as { models?: unknown } | null)?.models;
  if (!Array.isArray(models)) return [];
  return models
    .filter(
      (model): model is Record<string, unknown> => typeof model === 'object' && model !== null,
    )
    .filter((model) => model.visibility === undefined || model.visibility === LIST_VISIBILITY)
    .map((model) => (typeof model.slug === 'string' ? model.slug.trim() : ''))
    .filter((slug, index, slugs) => slug.length > 0 && slugs.indexOf(slug) === index);
};

/**
 * Reads the models Codex lists in its local cache, in provider order. Never launches
 * Codex or touches the network; falls back to built-in names when the cache is unusable.
 */
export const loadCodexModelCatalog = async (codexHomePath: string): Promise<CodexModelCatalog> => {
  const cachePath = path.join(resolveHomePath(codexHomePath), MODELS_CACHE_FILE);
  try {
    const stat = await fs.lstat(cachePath);
    if (!stat.isFile() || stat.size > MAX_CACHE_BYTES) {
      return fallback("Codex's local model cache was unavailable or empty.");
    }
    const models = listedSlugs(JSON.parse(await fs.readFile(cachePath, 'utf8')));
    return models.length
      ? { modelNames: models, fromLocalCache: true }
      : fallback("Codex's local model cache was unavailable or empty.");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === 'ENOENT'
      ? fallback("Codex's local model cache was unavailable or empty.")
      : fallback(
          `Could not read Codex's local model cache: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
  }
};
