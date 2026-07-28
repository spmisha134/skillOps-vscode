import { describe, expect, it } from 'vitest';
import {
  claudeActivity,
  claudeSkillData,
  extractClaudeUsage,
} from '../../src/insights/claude/claudeInsights';
import {
  extractGeminiUsage,
  geminiActivity,
  geminiSkillData,
} from '../../src/insights/gemini/geminiInsights';
import { parseJsonl } from '../../src/insights/parser/jsonlParser';

describe('Claude run insights', () => {
  it('deduplicates assistant usage and reads explicit skill attribution', () => {
    const events = parseJsonl(
      [
        {
          type: 'user',
          cwd: '/repo',
          message: { content: 'Review Kafka' },
        },
        {
          type: 'assistant',
          attributionSkill: 'kafka-review',
          message: {
            id: 'msg-1',
            usage: {
              input_tokens: 100,
              output_tokens: 20,
              cache_read_input_tokens: 50,
              cache_creation_input_tokens: 10,
            },
            content: [{ type: 'tool_use', name: 'Grep' }],
          },
        },
        {
          type: 'assistant',
          message: {
            id: 'msg-1',
            usage: { input_tokens: 100, output_tokens: 20 },
          },
        },
      ]
        .map((value) => JSON.stringify(value))
        .join('\n'),
    ).events;

    expect(extractClaudeUsage(events)).toMatchObject({
      inputTokens: 100,
      outputTokens: 20,
      cachedInputTokens: 50,
      cacheCreationInputTokens: 10,
      totalTokens: 180,
    });
    expect(claudeSkillData(events, ['kafka-review'])).toMatchObject({
      recorded: ['kafka-review'],
      matched: ['kafka-review'],
      command: 'Review Kafka',
    });
    expect(claudeActivity(events)).toEqual({ toolCallCount: 1, searchCount: 1 });
  });
});

describe('Gemini run insights', () => {
  it('deduplicates responses and uses activate_skill tool calls', () => {
    const events = parseJsonl(
      [
        { type: 'user', content: 'Review Kafka' },
        {
          type: 'gemini',
          id: 'g1',
          tokens: { input: 100, output: 20, cached: 40, thoughts: 5, tool: 3, total: 168 },
          toolCalls: [
            { name: 'activate_skill', args: { name: 'kafka-review' } },
            { name: 'grep_search', args: { pattern: 'Kafka' } },
          ],
        },
        {
          type: 'gemini',
          id: 'g1',
          tokens: { input: 100, output: 20, cached: 40, thoughts: 5, tool: 3, total: 168 },
        },
      ]
        .map((value) => JSON.stringify(value))
        .join('\n'),
    ).events;

    expect(extractGeminiUsage(events)).toMatchObject({
      inputTokens: 100,
      outputTokens: 20,
      cachedInputTokens: 40,
      reasoningOutputTokens: 5,
      toolTokens: 3,
      totalTokens: 168,
    });
    expect(geminiSkillData(events, ['kafka-review'])).toMatchObject({
      recorded: ['kafka-review'],
      matched: ['kafka-review'],
      command: 'Review Kafka',
    });
    expect(geminiActivity(events)).toEqual({ toolCallCount: 2, searchCount: 1 });
  });
});
