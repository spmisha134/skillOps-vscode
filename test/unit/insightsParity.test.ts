import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { extractClaudeUsage } from '../../src/insights/claude/claudeInsights';
import { buildInsightsReport } from '../../src/insights/insightsService';
import type { InsightsSettings } from '../../src/insights/models/settings';
import {
  InsightsCancelledError,
  latestEventTimeMs,
  parseJsonl,
  parseJsonlFile,
} from '../../src/insights/parser/jsonlParser';
import { insightMetrics } from '../../src/insights/presentation/insightMetrics';
import { normalizeSettings } from '../../src/insights/settings/insightsSettings';
import { extractTokenUsage } from '../../src/insights/usage/tokenUsageExtractor';
import { toViewModel } from '../../src/webviews/runInsights/viewModelMapper';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-insights-'));
  roots.push(root);
  return root;
};
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

const settingsFor = (overrides: Partial<InsightsSettings>): InsightsSettings =>
  normalizeSettings({
    codexHomePath: '~/.codex',
    claudeHomePath: '~/.claude',
    geminiHomePath: '~/.gemini',
    maxSessionsToScan: 250,
    autoRefreshEnabled: false,
    refreshIntervalSeconds: 10,
    completedRunQuietPeriodSeconds: 30,
    fallbackCompletedRunQuietPeriodSeconds: 120,
    largeOutputWarningBytes: 50_000,
    highOutputWarningBytes: 250_000,
    manySearchesThreshold: 10,
    showStatusBarWidget: true,
    enableSuggestions: true,
    ...overrides,
  });

const jsonl = (lines: readonly unknown[]): string =>
  `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`;

// Shape of a current Codex token_count event.
const CODEX_TOKEN_EVENT = {
  timestamp: '2026-12-20T10:15:00.000Z',
  type: 'event_msg',
  payload: {
    type: 'token_count',
    info: {
      total_token_usage: {
        input_tokens: 217_197,
        cached_input_tokens: 192_256,
        output_tokens: 2_021,
        reasoning_output_tokens: 637,
        total_tokens: 219_218,
      },
      last_token_usage: {
        input_tokens: 29_865,
        cached_input_tokens: 29_000,
        output_tokens: 120,
        reasoning_output_tokens: 20,
        total_tokens: 29_985,
      },
      model_context_window: 258_400,
    },
    rate_limits: {
      limit_id: 'codex',
      plan_type: 'plus',
      primary: { used_percent: 4, window_minutes: 300, resets_at: 1_798_000_000 },
      secondary: { used_percent: 61.5, window_minutes: 10_080, resets_at: 1_798_400_000 },
      credits: { has_credits: true, unlimited: false, balance: '12.50' },
    },
  },
};

describe('Codex usage', () => {
  it('separates cumulative session usage from the latest context', () => {
    const usage = extractTokenUsage(parseJsonl(jsonl([CODEX_TOKEN_EVENT])).events);

    expect(usage).toMatchObject({
      totalTokens: 219_218,
      inputTokens: 217_197,
      cachedInputTokens: 192_256,
      lastTurnTotalTokens: 29_985,
      lastTurnInputTokens: 29_865,
      lastTurnCachedInputTokens: 29_000,
      contextWindowTokens: 258_400,
      planType: 'plus',
      rateLimitId: 'codex',
      rateLimitUsedPercent: 4,
      primaryRateLimit: { usedPercent: 4, windowMinutes: 300, resetsAtEpochSeconds: 1_798_000_000 },
      secondaryRateLimit: { usedPercent: 61.5, windowMinutes: 10_080 },
      usageCredits: { hasCredits: true, unlimited: false, balance: '12.50' },
    });
  });

  it('explains every metric in the table', () => {
    const usage = extractTokenUsage(parseJsonl(jsonl([CODEX_TOKEN_EVENT])).events);
    const rows = insightMetrics(
      {
        path: '/s.jsonl',
        fileName: 's.jsonl',
        lastModifiedMs: 0,
        sizeBytes: 1,
        matchedSkillNames: [],
        recordedSkillNames: [],
        tokenUsage: usage,
        efficiencySummary: { searchCount: 2, toolCallCount: 5, warnings: [] },
        warnings: [],
      },
      'codex',
    );
    const row = (section: string, name: string) =>
      rows.find((item) => item.section === section && item.name === name)?.value;

    expect(row('Session tokens', 'Total')).toBe('219,218');
    expect(row('Latest context', 'Total')).toBe('29,985');
    expect(row('Context', 'Approximate capacity left')).toBe('228,415');
    expect(row('Limits', '5-hour limit usage')).toBe('4.0% used · 96.0% left');
    expect(row('Limits', 'Weekly limit usage')).toBe('61.5% used · 38.5% left');
    expect(row('Credits', 'Balance')).toBe('12.50');
    expect(row('Credits', 'Available')).toBe('Yes');
    expect(row('Activity', 'Tool calls')).toBe('5');
    // The legacy single figure is not repeated when windowed limits exist.
    expect(row('Limits', 'Provider usage')).toBeUndefined();
    expect(rows.every((item) => item.explanation.length > 0)).toBe(true);
  });
});

describe('Claude usage', () => {
  it('reports the latest assistant call, model, and cache writes', () => {
    const call = (id: string, usage: Record<string, unknown>, model = 'claude-opus-5-5') => ({
      type: 'assistant',
      message: { id, model, usage },
    });
    const usage = extractClaudeUsage(
      parseJsonl(
        jsonl([
          call('m1', { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 1_000 }),
          call('m1', { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 1_000 }),
          call('m2', {
            input_tokens: 4,
            output_tokens: 50,
            cache_read_input_tokens: 1_000,
            server_tool_use: { web_search_requests: 2 },
          }),
        ]),
      ).events,
    );

    expect(usage).toMatchObject({
      totalTokens: 2_069,
      cacheCreationInputTokens: 1_000,
      lastTurnTotalTokens: 1_054,
      lastTurnCachedInputTokens: 1_000,
      modelName: 'claude-opus-5-5',
      turnCount: 2,
      serverWebSearchRequests: 2,
    });
  });
});

describe('Run Insights report', () => {
  it('uses the latest event time, hides subagents, and lists prompts', async () => {
    const codexHome = await createRoot();
    const project = await createRoot();
    const sessions = path.join(codexHome, 'sessions');
    await fs.mkdir(sessions, { recursive: true });
    await fs.writeFile(
      path.join(sessions, 'rollout-main.jsonl'),
      jsonl([
        {
          timestamp: '2026-12-20T10:00:00.000Z',
          type: 'session_meta',
          payload: { id: '519cb301-f5cf-76c0-a1db-8ef3580d7800', cwd: project },
        },
        {
          timestamp: '2026-12-20T10:01:00.000Z',
          type: 'event_msg',
          payload: { type: 'user_message', message: 'Plan the parser' },
        },
        {
          timestamp: '2026-12-20T10:05:00.000Z',
          type: 'event_msg',
          payload: { type: 'user_message', message: '<turn_aborted>x</turn_aborted>' },
        },
        CODEX_TOKEN_EVENT,
      ]),
    );
    await fs.writeFile(
      path.join(sessions, 'rollout-subagent.jsonl'),
      jsonl([
        {
          type: 'session_meta',
          payload: {
            id: '419cb301-f5cf-76c0-a1db-8ef3580d7800',
            cwd: project,
            source: { subagent: { thread_spawn: {} } },
          },
        },
      ]),
    );

    const report = await buildInsightsReport(project, settingsFor({ codexHomePath: codexHome }));
    const [run] = toViewModel(report).runs;

    expect(report.insights).toHaveLength(1);
    expect(report.insights[0]?.lastModifiedMs).toBe(Date.parse('2026-12-20T10:15:00.000Z'));
    expect(report.warnings).toContain(
      'Hid 1 Codex subagent session(s); open their parent session instead.',
    );
    expect(run?.prompts).toEqual(['Plan the parser']);
    expect(run?.tokens.map((metric) => metric.label)).toContain('Latest context');
    expect(run?.metrics?.length).toBeGreaterThan(10);
  });

  it('stops when the scan is cancelled', async () => {
    const codexHome = await createRoot();
    await fs.mkdir(path.join(codexHome, 'sessions'), { recursive: true });
    const controller = new AbortController();
    controller.abort();

    await expect(
      buildInsightsReport(
        await createRoot(),
        settingsFor({ codexHomePath: codexHome }),
        'codex',
        controller.signal,
      ),
    ).rejects.toBeInstanceOf(InsightsCancelledError);
  });
});

describe('streaming parser', () => {
  it('matches the in-memory parser line for line', async () => {
    const file = path.join(await createRoot(), 'session.jsonl');
    const content =
      '{"type":"a","timestamp":"2026-01-01T00:00:00Z"}\r\nnot json\n\n[]\n{"type":"b"}';
    await fs.writeFile(file, content);

    const streamed = await parseJsonlFile(file);

    expect(streamed).toEqual(parseJsonl(content));
    expect(latestEventTimeMs(streamed.events)).toBe(Date.parse('2026-01-01T00:00:00Z'));
  });
});

describe('JSONL record splitting', () => {
  it('keeps U+2028 and U+2029 inside a record and splits only on newlines', async () => {
    const { promises: fsp } = await import('node:fs');
    const os = await import('node:os');
    const nodePath = await import('node:path');
    const { jsonlRecords, parseJsonlFile } = await import('../../src/insights/parser/jsonlParser');
    const dir = await fsp.mkdtemp(nodePath.join(os.tmpdir(), 'skillops-jsonl-'));
    const file = nodePath.join(dir, 'session.jsonl');
    const lines = [
      JSON.stringify({ type: 'a', text: 'before\u2028after' }),
      JSON.stringify({ type: 'b', text: 'x\u2029y' }),
      JSON.stringify({ type: 'c' }),
    ];
    await fsp.writeFile(file, `${lines[0]}\r\n${lines[1]}\n\n${lines[2]}`);
    try {
      const result = await parseJsonlFile(file);
      expect(result.warnings).toEqual([]);
      expect(result.events.map((event) => event.type)).toEqual(['a', 'b', 'c']);
      expect(result.events.map((event) => event.lineNumber)).toEqual([1, 2, 4]);

      const chunks = async function* () {
        yield '{"a":1}\n{"b":';
        yield '2}\r';
        yield '\n{"c":3}';
      };
      const records: string[] = [];
      for await (const record of jsonlRecords(chunks())) records.push(record);
      expect(records).toEqual(['{"a":1}', '{"b":2}', '{"c":3}']);
    } finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });
});
