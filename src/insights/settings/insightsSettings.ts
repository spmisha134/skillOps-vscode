import { INSIGHTS_CONFIG } from '../constants';
import type { InsightsSettings } from '../models/settings';

export const normalizeSettings = (settings: InsightsSettings): InsightsSettings => {
  const largeOutputWarningBytes = Math.max(1, settings.largeOutputWarningBytes);
  return {
    ...settings,
    codexHomePath: settings.codexHomePath.trim() || INSIGHTS_CONFIG.defaults.codexHome,
    claudeHomePath: settings.claudeHomePath.trim() || INSIGHTS_CONFIG.defaults.claudeHome,
    geminiHomePath: settings.geminiHomePath.trim() || INSIGHTS_CONFIG.defaults.geminiHome,
    maxSessionsToScan: Math.max(1, settings.maxSessionsToScan),
    refreshIntervalSeconds: Math.max(
      INSIGHTS_CONFIG.minimumRefreshIntervalSeconds,
      settings.refreshIntervalSeconds,
    ),
    completedRunQuietPeriodSeconds: Math.max(0, settings.completedRunQuietPeriodSeconds),
    fallbackCompletedRunQuietPeriodSeconds: Math.max(
      0,
      settings.fallbackCompletedRunQuietPeriodSeconds,
    ),
    largeOutputWarningBytes,
    highOutputWarningBytes: Math.max(largeOutputWarningBytes, settings.highOutputWarningBytes),
    manySearchesThreshold: Math.max(1, settings.manySearchesThreshold),
  };
};
