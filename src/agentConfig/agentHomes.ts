import { resolveHomePath } from '../insights/session/codexSessionScanner';
import { INSIGHTS_CONFIG } from '../insights/constants';
import { normalizeSettings } from '../insights/settings/insightsSettings';
import type { InsightsSettings } from '../insights/models/settings';
import type { AgentHomes } from './models';

/**
 * Agent homes from the SkillOps settings. A setting left at its default follows the
 * agent's own environment variable (CODEX_HOME, CLAUDE_CONFIG_DIR), as the CLIs do.
 */
export const agentHomes = (
  settings: InsightsSettings,
  env: NodeJS.ProcessEnv = process.env,
): AgentHomes => {
  const normalized = normalizeSettings(settings);
  const defaults = INSIGHTS_CONFIG.defaults;
  const pick = (value: string, fallback: string, variable: string | undefined) =>
    resolveHomePath(value === fallback && variable?.trim() ? variable.trim() : value);
  return {
    codexHome: pick(normalized.codexHomePath, defaults.codexHome, env.CODEX_HOME),
    claudeHome: pick(normalized.claudeHomePath, defaults.claudeHome, env.CLAUDE_CONFIG_DIR),
    geminiHome: resolveHomePath(normalized.geminiHomePath),
  };
};
