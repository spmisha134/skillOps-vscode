import * as vscode from 'vscode';
import { planSkillGeneration } from './generation/skillGenerator';
import { CREATION_MESSAGES } from './messages';
import type { SkillDefinition, SkillPlatform } from './models/skill';
import { executeSkillPlan, SkillPlanExecutionError } from './skillPlanExecutor';
import type { SkillPlanTarget } from './skillPlanTarget';

function relativeSegments(relativePath: string): string[] {
  return relativePath.split('/').filter(Boolean);
}

class VsCodeSkillPlanTarget implements SkillPlanTarget {
  constructor(private readonly root: vscode.Uri) {}

  async createDirectory(relativePath: string): Promise<void> {
    await vscode.workspace.fs.createDirectory(
      vscode.Uri.joinPath(this.root, ...relativeSegments(relativePath)),
    );
  }

  async writeFile(relativePath: string, content: string): Promise<void> {
    const segments = relativeSegments(relativePath);
    const file = vscode.Uri.joinPath(this.root, ...segments);
    await vscode.workspace.fs.createDirectory(
      vscode.Uri.joinPath(this.root, ...segments.slice(0, -1)),
    );
    await vscode.workspace.fs.writeFile(file, new TextEncoder().encode(content));
  }
}

async function assertTargetDoesNotExist(target: vscode.Uri): Promise<void> {
  try {
    await vscode.workspace.fs.stat(target);
  } catch (error) {
    if (
      error instanceof vscode.FileSystemError &&
      error.code === CREATION_MESSAGES.fileNotFoundCode
    )
      return;
    throw error;
  }
  throw new Error(CREATION_MESSAGES.duplicate);
}

export async function writeSkill(
  workspace: vscode.WorkspaceFolder,
  platform: SkillPlatform,
  definition: SkillDefinition,
): Promise<vscode.Uri> {
  const plan = planSkillGeneration(platform, definition);
  const skillUri = vscode.Uri.joinPath(workspace.uri, ...relativeSegments(plan.skillRelativePath));
  await assertTargetDoesNotExist(skillUri);

  let completedOperations = 0;
  try {
    await vscode.workspace.fs.createDirectory(skillUri);
    completedOperations = 1;
    completedOperations += await executeSkillPlan(
      plan.entries,
      new VsCodeSkillPlanTarget(skillUri),
    );
    return skillUri;
  } catch (error) {
    const planOperations = error instanceof SkillPlanExecutionError ? error.completedOperations : 0;
    const cause = error instanceof SkillPlanExecutionError ? error.cause : error;
    throw new Error(
      `Skill creation stopped after ${
        completedOperations + planOperations
      } operation(s); partial files may remain. ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    );
  }
}
