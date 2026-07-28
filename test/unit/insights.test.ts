import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateEfficiency } from '../../src/insights/analysis/efficiencyCalculator';
import {
  invocationCommand,
  matchSkills,
  recordedSkillNames,
} from '../../src/insights/analysis/skillUsageMatcher';
import { buildInsightsReport } from '../../src/insights/insightsService';
import { parseJsonl } from '../../src/insights/parser/jsonlParser';
import { resolveHomePath } from '../../src/insights/session/codexSessionScanner';
import { discoverSkills } from '../../src/insights/session/skillCatalog';
import { normalizeSettings } from '../../src/insights/settings/insightsSettings';
import { extractTokenUsage } from '../../src/insights/usage/tokenUsageExtractor';

const settings = normalizeSettings({
  codexHomePath: '~/.codex',
  claudeHomePath: '~/.claude',
  geminiHomePath: '~/.gemini',
  maxSessionsToScan: 200,
  autoRefreshEnabled: true,
  refreshIntervalSeconds: 10,
  completedRunQuietPeriodSeconds: 30,
  fallbackCompletedRunQuietPeriodSeconds: 120,
  largeOutputWarningBytes: 10_000,
  highOutputWarningBytes: 100_000,
  manySearchesThreshold: 2,
  showStatusBarWidget: true,
  enableSuggestions: true,
});

describe('Codex insights parity', () => {
  it('keeps readable events and warns for malformed lines', () => {
    const parsed = parseJsonl('{"type":"message"}\nnot json\n[]\n');
    expect(parsed.events).toHaveLength(3);
    expect(parsed.warnings).toHaveLength(2);
  });

  it('extracts the current Codex token schema', () => {
    const events = parseJsonl(
      '{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":217197,"cached_input_tokens":192256,"output_tokens":2021,"reasoning_output_tokens":637,"total_tokens":219218},"last_token_usage":{"input_tokens":29865}},"rate_limits":{"primary":{"used_percent":4.0}}}}\n',
    ).events;
    expect(extractTokenUsage(events)).toMatchObject({
      inputTokens: 217197,
      cachedInputTokens: 192256,
      outputTokens: 2021,
      reasoningOutputTokens: 637,
      totalTokens: 219218,
      rateLimitUsedPercent: 4,
    });
  });

  it('matches explicit metadata and captures its invoking command', () => {
    const events = parseJsonl(
      '{"type":"event_msg","payload":{"type":"user_message","message":"$update-deps run the skill"}}\n' +
        '{"type":"response_item","payload":{"type":"message","role":"user","content":[{"text":"<skill><name>update-deps</name><path>/repo/.agents/skills/update-deps/SKILL.md</path></skill>" }]}}\n',
    ).events;
    expect(recordedSkillNames(events)).toEqual(['update-deps']);
    expect(matchSkills(events, ['another-dep', 'update-deps'])).toEqual(['update-deps']);
    expect(invocationCommand(events)).toBe('$update-deps run the skill');
  });

  it('calculates ratios and warnings', () => {
    const events = parseJsonl(
      '{"type":"tool_call","payload":{"search_query":[{"q":"kafka"}]}}\n' +
        '{"type":"tool_call","payload":{"cmd":"rg Skill"}}\n' +
        '{"type":"token_count","payload":{"usage":{"input_tokens":1000,"output_tokens":250,"cached_input_tokens":400,"reasoning_output_tokens":50}}}\n',
    ).events;
    const summary = calculateEfficiency(events, extractTokenUsage(events), 20_000, settings);
    expect(summary).toMatchObject({
      outputInputRatio: 0.25,
      cachedInputPercent: 40,
      reasoningOutputPercent: 20,
      searchCount: 2,
    });
    expect(summary.warnings).toHaveLength(2);
  });

  it('resolves tilde paths without assuming a fixed home', () => {
    expect(resolveHomePath('~/.codex', '/users/test')).toBe('/users/test/.codex');
  });

  it('treats missing and empty skill directories as normal discovery states', async () => {
    const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-project-'));
    try {
      await expect(discoverSkills(projectRoot)).resolves.toEqual({
        skills: [],
        status: 'none',
      });

      await fs.mkdir(path.join(projectRoot, '.agents', 'skills'), { recursive: true });
      await expect(discoverSkills(projectRoot)).resolves.toEqual({
        skills: [],
        status: 'none',
      });
    } finally {
      await fs.rm(projectRoot, { recursive: true, force: true });
    }
  });

  it('loads sessions without skill-discovery warnings and leaves them unmatched', async () => {
    const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-project-'));
    const codexHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-codex-'));
    try {
      const sessionsDirectory = path.join(codexHome, 'sessions');
      await fs.mkdir(sessionsDirectory);
      await fs.writeFile(
        path.join(sessionsDirectory, 'rollout-test.jsonl'),
        `${JSON.stringify({
          type: 'session_meta',
          payload: { cwd: projectRoot },
        })}\n`,
      );

      const report = await buildInsightsReport(projectRoot, {
        ...settings,
        codexHomePath: codexHome,
      });

      expect(report.insights).toHaveLength(1);
      expect(report.insights[0]?.matchedSkillNames).toEqual([]);
      expect(report.warnings).toEqual([]);
    } finally {
      await Promise.all([
        fs.rm(projectRoot, { recursive: true, force: true }),
        fs.rm(codexHome, { recursive: true, force: true }),
      ]);
    }
  });

  it('orders report sessions from newest to oldest regardless of filename priority', async () => {
    const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-project-order-'));
    const codexHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-codex-order-'));
    try {
      const sessionsDirectory = path.join(codexHome, 'sessions');
      await fs.mkdir(sessionsDirectory);
      const olderRollout = path.join(sessionsDirectory, 'rollout-older.jsonl');
      const newerSession = path.join(sessionsDirectory, 'newer.jsonl');
      const event = `${JSON.stringify({
        type: 'session_meta',
        payload: { cwd: projectRoot },
      })}\n`;
      await Promise.all([fs.writeFile(olderRollout, event), fs.writeFile(newerSession, event)]);
      await fs.utimes(olderRollout, new Date(1_000), new Date(1_000));
      await fs.utimes(newerSession, new Date(2_000), new Date(2_000));

      const report = await buildInsightsReport(projectRoot, {
        ...settings,
        codexHomePath: codexHome,
      });

      expect(report.insights.map(({ fileName }) => fileName)).toEqual([
        'newer.jsonl',
        'rollout-older.jsonl',
      ]);
    } finally {
      await Promise.all([
        fs.rm(projectRoot, { recursive: true, force: true }),
        fs.rm(codexHome, { recursive: true, force: true }),
      ]);
    }
  });
});
