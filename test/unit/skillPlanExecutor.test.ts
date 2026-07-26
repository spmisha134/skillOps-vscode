import { describe, expect, it, vi } from 'vitest';
import type { SkillGenerationEntry } from '../../src/skills/models/generation';
import { executeSkillPlan } from '../../src/skills/skillPlanExecutor';
import type { SkillPlanTarget } from '../../src/skills/skillPlanTarget';

const entries: readonly SkillGenerationEntry[] = [
  { kind: 'file', relativePath: 'SKILL.md', content: 'skill' },
  { kind: 'directory', relativePath: 'scripts/' },
  { kind: 'file', relativePath: 'agents/openai.yaml', content: 'agent' },
];

describe('skill plan executor', () => {
  it('executes filesystem operations sequentially in plan order', async () => {
    const operations: string[] = [];
    const target: SkillPlanTarget = {
      createDirectory: vi.fn(async (path) => {
        operations.push(`directory:${path}`);
      }),
      writeFile: vi.fn(async (path) => {
        operations.push(`file:${path}`);
      }),
    };

    await expect(executeSkillPlan(entries, target)).resolves.toBe(3);
    expect(operations).toEqual(['file:SKILL.md', 'directory:scripts/', 'file:agents/openai.yaml']);
  });

  it('stops at the first failure and reports completed operations', async () => {
    const failure = new Error('read-only workspace');
    const target: SkillPlanTarget = {
      createDirectory: vi.fn(async () => {
        throw failure;
      }),
      writeFile: vi.fn(async () => undefined),
    };

    const result = executeSkillPlan(entries, target);
    await expect(result).rejects.toMatchObject({
      completedOperations: 1,
      cause: failure,
    });
    expect(target.writeFile).toHaveBeenCalledTimes(1);
  });
});
