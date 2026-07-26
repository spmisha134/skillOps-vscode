import { describe, expect, it } from 'vitest';
import {
  defaultPrompt,
  normalizeSkillName,
  planSkillGeneration,
} from '../../src/skills/generation/skillGenerator';

describe('skill generation parity', () => {
  it('normalizes names like IntelliJ', () => {
    expect(normalizeSkillName('  Kafka  Review!! ')).toBe('kafka-review');
    expect(() => normalizeSkillName('!!!')).toThrow(/supported character/);
  });

  it('creates the Codex file set and exact metadata', () => {
    const definition = {
      name: 'Kafka Review',
      description: 'Review Kafka changes.',
      createScriptsDirectory: true,
      createAssetsDirectory: true,
    };
    const plan = planSkillGeneration('codex', definition);
    expect(plan.skillRelativePath).toBe('.agents/skills/kafka-review');
    expect(plan.entries.map((entry) => entry.relativePath)).toEqual([
      'SKILL.md',
      'references/instructions.md',
      'references/validation.md',
      'references/examples.md',
      'scripts/',
      'assets/',
      'agents/openai.yaml',
    ]);
    expect(plan.entries[0]).toMatchObject({
      kind: 'file',
      content: expect.stringContaining('name: kafka-review'),
    });
    expect(plan.entries.at(-1)).toMatchObject({
      kind: 'file',
      content: expect.stringContaining('display_name: "Kafka Review"'),
    });
    expect(defaultPrompt(definition)).toBe(
      'Use $kafka-review to review Kafka changes. Follow the workflow in references/instructions.md, validate using references/validation.md, and use references/examples.md when examples are needed.',
    );
  });

  it.each([
    ['claude', '.claude/skills/kafka-review'],
    ['gemini', '.gemini/skills/kafka-review'],
  ] as const)('creates %s skills without OpenAI metadata', (platform, path) => {
    const plan = planSkillGeneration(platform, {
      name: 'Kafka Review',
      description: 'Review Kafka',
      createScriptsDirectory: false,
      createAssetsDirectory: false,
    });
    expect(plan.skillRelativePath).toBe(path);
    expect(plan.entries.some((entry) => entry.relativePath === 'agents/openai.yaml')).toBe(false);
  });
});
