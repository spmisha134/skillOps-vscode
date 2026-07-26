import type { SkillGenerationEntry } from './models/generation';
import type { SkillPlanTarget } from './skillPlanTarget';

export class SkillPlanExecutionError extends Error {
  constructor(
    readonly completedOperations: number,
    override readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'SkillPlanExecutionError';
  }
}

export async function executeSkillPlan(
  entries: readonly SkillGenerationEntry[],
  target: SkillPlanTarget,
): Promise<number> {
  return entries.reduce<Promise<number>>(async (completedOperations, entry) => {
    const completed = await completedOperations;

    try {
      await (entry.kind === 'directory'
        ? target.createDirectory(entry.relativePath)
        : target.writeFile(entry.relativePath, entry.content));
      return completed + 1;
    } catch (error) {
      throw new SkillPlanExecutionError(completed, error);
    }
  }, Promise.resolve(0));
}
