import * as vscode from 'vscode';
import { type MenuEntry, SKILLOPS_MENU } from '../menu/skillOpsMenu';

export const SKILLOPS_SIDEBAR_VIEW_ID = 'skillops.sidebar';

/** Static launcher: the same entries as the Explorer right-click SkillOps menu. */
export class SkillOpsTreeProvider implements vscode.TreeDataProvider<MenuEntry> {
  getTreeItem(element: MenuEntry): vscode.TreeItem {
    if (element.kind === 'group') {
      // Providers start expanded; their Sessions and Skills groups start collapsed.
      const topLevel = SKILLOPS_MENU.includes(element);
      const item = new vscode.TreeItem(
        element.label,
        topLevel
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed,
      );
      item.iconPath = new vscode.ThemeIcon(element.icon);
      return item;
    }

    const item = new vscode.TreeItem(element.label, vscode.TreeItemCollapsibleState.None);
    item.iconPath = new vscode.ThemeIcon(element.icon);
    item.command = { command: element.command, title: element.label };
    item.contextValue = 'skillops.action';
    return item;
  }

  getChildren(element?: MenuEntry): MenuEntry[] {
    if (element == null) return [...SKILLOPS_MENU];
    return element.kind === 'group' ? [...element.children] : [];
  }
}
