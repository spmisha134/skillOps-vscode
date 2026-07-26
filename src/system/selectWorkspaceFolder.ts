import * as vscode from 'vscode';

export async function selectWorkspaceFolder(
  resource?: vscode.Uri,
): Promise<vscode.WorkspaceFolder | undefined> {
  if (resource) {
    const containing = vscode.workspace.getWorkspaceFolder(resource);
    if (containing) return containing;
  }
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    void vscode.window.showErrorMessage('SkillOps requires an open workspace folder.');
    return undefined;
  }
  if (folders.length === 1) return folders[0];
  const selected = await vscode.window.showQuickPick(
    folders.map((folder) => ({ label: folder.name, description: folder.uri.fsPath, folder })),
    { title: 'Select the workspace for SkillOps', placeHolder: 'Workspace folder' },
  );
  return selected?.folder;
}
