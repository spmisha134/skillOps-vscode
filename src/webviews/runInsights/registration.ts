import { ViewColumn } from 'vscode';

export const runInsightsWebviewDescriptor = {
  id: 'skillops.runInsights',
  title: 'SkillOps: Codex Run Insights',
  iconPath: {
    light: ['media', 'skillops.png'],
    dark: ['media', 'skillops-dark.png'],
  },
  column: ViewColumn.Active,
  retainContextWhenHidden: true,
  enableFindWidget: true,
} as const;
