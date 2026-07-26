import * as vscode from 'vscode';
import { Commands } from '../constants.commands';

export const SKILLOPS_SIDEBAR_VIEW_ID = 'skillops.sidebar';

type Platform = 'codex' | 'claude' | 'gemini';

interface PlatformNode {
  readonly kind: 'platform';
  readonly platform: Platform;
  readonly label: string;
  readonly icon: string;
}

interface ActionNode {
  readonly kind: 'action';
  readonly label: string;
  readonly command: string;
  readonly icon: string;
}

type SkillOpsNode = PlatformNode | ActionNode;

const PLATFORMS: readonly PlatformNode[] = [
  { kind: 'platform', platform: 'codex', label: 'Codex', icon: 'sparkle' },
  { kind: 'platform', platform: 'claude', label: 'Claude', icon: 'sparkle' },
  { kind: 'platform', platform: 'gemini', label: 'Gemini', icon: 'sparkle' },
];

const ACTIONS: Readonly<Record<Platform, readonly ActionNode[]>> = {
  codex: [
    {
      kind: 'action',
      label: 'Create Skill',
      command: Commands.CreateCodexSkill,
      icon: 'add',
    },
    {
      kind: 'action',
      label: 'Show Run Insights',
      command: Commands.ShowRunInsights,
      icon: 'graph',
    },
  ],
  claude: [
    {
      kind: 'action',
      label: 'Create Skill',
      command: Commands.CreateClaudeSkill,
      icon: 'add',
    },
  ],
  gemini: [
    {
      kind: 'action',
      label: 'Create Skill',
      command: Commands.CreateGeminiSkill,
      icon: 'add',
    },
  ],
};

export class SkillOpsTreeProvider implements vscode.TreeDataProvider<SkillOpsNode> {
  getTreeItem(element: SkillOpsNode): vscode.TreeItem {
    if (element.kind === 'platform') {
      const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.Expanded);
      item.iconPath = new vscode.ThemeIcon(element.icon);
      return item;
    }

    const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.None);
    item.iconPath = new vscode.ThemeIcon(element.icon);
    item.command = { command: element.command, title: element.label };
    item.contextValue = 'skillops.action';
    return item;
  }

  getChildren(element?: SkillOpsNode): SkillOpsNode[] {
    if (element == null) return [...PLATFORMS];
    return element.kind === 'platform' ? [...ACTIONS[element.platform]] : [];
  }
}
