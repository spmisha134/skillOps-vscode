import * as vscode from 'vscode';
import { Commands } from '../constants.commands';
import { SKILL_PLATFORMS, type SkillPlatform } from '../skills/models/skill';

export const SKILLOPS_SIDEBAR_VIEW_ID = 'skillops.sidebar';

interface PlatformNode {
  readonly kind: 'platform';
  readonly platform: SkillPlatform;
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

const PLATFORMS: readonly PlatformNode[] = (
  Object.keys(SKILL_PLATFORMS) as readonly SkillPlatform[]
).map((platform) => ({
  kind: 'platform',
  platform,
  label: SKILL_PLATFORMS[platform].displayName,
  icon: 'sparkle',
}));

const COPY_SKILLS: ActionNode = {
  kind: 'action',
  label: 'Copy Skills',
  command: Commands.CopySkills,
  icon: 'files',
};

const ACTIONS: Readonly<Record<SkillPlatform, readonly ActionNode[]>> = {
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
      command: Commands.ShowCodexRunInsights,
      icon: 'graph',
    },
    {
      kind: 'action',
      label: 'Resume Session',
      command: Commands.ResumeCodexSession,
      icon: 'debug-continue',
    },
  ],
  claude: [
    {
      kind: 'action',
      label: 'Create Skill',
      command: Commands.CreateClaudeSkill,
      icon: 'add',
    },
    {
      kind: 'action',
      label: 'Show Run Insights',
      command: Commands.ShowClaudeRunInsights,
      icon: 'graph',
    },
    {
      kind: 'action',
      label: 'Resume Session',
      command: Commands.ResumeClaudeSession,
      icon: 'debug-continue',
    },
  ],
  gemini: [
    {
      kind: 'action',
      label: 'Create Skill',
      command: Commands.CreateGeminiSkill,
      icon: 'add',
    },
    {
      kind: 'action',
      label: 'Show Run Insights',
      command: Commands.ShowGeminiRunInsights,
      icon: 'graph',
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
    if (element == null) return [...PLATFORMS, COPY_SKILLS];
    return element.kind === 'platform' ? [...ACTIONS[element.platform]] : [];
  }
}
