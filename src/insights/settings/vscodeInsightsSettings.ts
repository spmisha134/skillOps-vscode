import * as vscode from 'vscode';
import { INSIGHTS_CONFIG } from '../constants';
import type { InsightsSettings } from '../models/settings';

export const readInsightsSettings = (): InsightsSettings => {
  const { keys, defaults } = INSIGHTS_CONFIG;
  const config = vscode.workspace.getConfiguration(INSIGHTS_CONFIG.section);
  return {
    codexHomePath: config.get(keys.codexHome, defaults.codexHome),
    claudeHomePath: config.get(keys.claudeHome, defaults.claudeHome),
    geminiHomePath: config.get(keys.geminiHome, defaults.geminiHome),
    maxSessionsToScan: config.get(keys.maxSessionsToScan, defaults.maxSessionsToScan),
    autoRefreshEnabled: config.get(keys.autoRefreshEnabled, defaults.autoRefreshEnabled),
    refreshIntervalSeconds: config.get(
      keys.refreshIntervalSeconds,
      defaults.refreshIntervalSeconds,
    ),
    completedRunQuietPeriodSeconds: config.get(
      keys.completedRunQuietPeriodSeconds,
      defaults.completedRunQuietPeriodSeconds,
    ),
    fallbackCompletedRunQuietPeriodSeconds: config.get(
      keys.fallbackCompletedRunQuietPeriodSeconds,
      defaults.fallbackCompletedRunQuietPeriodSeconds,
    ),
    largeOutputWarningBytes: config.get(
      keys.largeOutputWarningBytes,
      defaults.largeOutputWarningBytes,
    ),
    highOutputWarningBytes: config.get(
      keys.highOutputWarningBytes,
      defaults.highOutputWarningBytes,
    ),
    manySearchesThreshold: config.get(keys.manySearchesThreshold, defaults.manySearchesThreshold),
    showStatusBarWidget: config.get(keys.showStatusBarWidget, defaults.showStatusBarWidget),
    enableSuggestions: config.get(keys.enableSuggestions, defaults.enableSuggestions),
  };
};
