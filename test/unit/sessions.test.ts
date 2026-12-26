import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { normalizeSettings } from '../../src/insights/settings/insightsSettings';
import type { InsightsSettings } from '../../src/insights/models/settings';
import { parseJsonl } from '../../src/insights/parser/jsonlParser';
import { findClaudeProjectSessions } from '../../src/sessions/claudeSessionService';
import { extractCodexSessionMetadata } from '../../src/sessions/codexSessionMetadata';
import { findCodexProjectSessions } from '../../src/sessions/codexSessionService';
import type { CodexSession } from '../../src/sessions/models';
import {
  claudeContinueCommand,
  claudeNamedSessionCommand,
  claudeResumeCommand,
  claudeSessionPickerCommand,
  codexResumeCommand,
} from '../../src/sessions/resumeCommands';
import { filterSessions, matchesSessionQuery } from '../../src/sessions/sessionSearch';

const SESSION_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_SESSION_ID = '99999999-8888-7777-6666-555555555555';

const temporaryRoots: string[] = [];

const createRoot = async (): Promise<string> => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-sessions-'));
  temporaryRoots.push(root);
  return root;
};

const writeJsonl = async (file: string, lines: readonly unknown[]): Promise<void> => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
};

const settingsFor = (overrides: Partial<InsightsSettings>): InsightsSettings =>
  normalizeSettings({
    codexHomePath: '~/.codex',
    claudeHomePath: '~/.claude',
    geminiHomePath: '~/.gemini',
    maxSessionsToScan: 50,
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

const codexSession = (overrides: Partial<CodexSession> = {}): CodexSession => ({
  resumeTarget: { sessionId: SESSION_ID, workingDirectory: '/work/project' },
  initialPrompt: 'Review the consumer rebalance path',
  userPrompts: ['Review the consumer rebalance path'],
  skillNames: ['kafka-review'],
  lastModifiedMs: 1,
  sessionPath: '/sessions/a.jsonl',
  ...overrides,
});

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })),
  );
});

describe('Codex session metadata', () => {
  it('prefers the explicit user prompt over injected instruction content', () => {
    const { events } = parseJsonl(
      [
        JSON.stringify({
          type: 'session_meta',
          payload: { id: SESSION_ID, cwd: '/work/project' },
        }),
        JSON.stringify({
          type: 'response_item',
          payload: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: '<AGENTS.md>project instructions</AGENTS.md>' }],
          },
        }),
        JSON.stringify({
          type: 'event_msg',
          payload: { type: 'user_message', message: '  Fix   the rebalance bug  ' },
        }),
      ].join('\n'),
    );

    expect(extractCodexSessionMetadata(events, `rollout-${SESSION_ID}.jsonl`)).toMatchObject({
      sessionId: SESSION_ID,
      workingDirectory: path.resolve('/work/project'),
      initialPrompt: 'Fix the rebalance bug',
      isSubagent: false,
    });
  });

  it('falls back to the session ID recorded in the file name', () => {
    const { events } = parseJsonl('{"type":"response_item","payload":{}}\n');
    expect(extractCodexSessionMetadata(events, `rollout-${SESSION_ID}.jsonl`)?.sessionId).toBe(
      SESSION_ID,
    );
  });

  it('returns no metadata when no resumable session ID exists', () => {
    const { events } = parseJsonl('{"type":"response_item","payload":{}}\n');
    expect(extractCodexSessionMetadata(events, 'rollout-unknown.jsonl')).toBeUndefined();
  });
});

describe('Codex session discovery', () => {
  it('keeps current-project sessions and warns about unrelated ones', async () => {
    const codexHome = await createRoot();
    const projectRoot = await createRoot();
    await writeJsonl(path.join(codexHome, 'sessions', `rollout-${SESSION_ID}.jsonl`), [
      { type: 'session_meta', payload: { id: SESSION_ID, cwd: projectRoot } },
      { type: 'event_msg', payload: { type: 'user_message', message: 'Resume this task' } },
      { type: 'token_count', payload: { type: 'token_count', total_tokens: 4321 } },
    ]);
    await writeJsonl(path.join(codexHome, 'sessions', `rollout-${OTHER_SESSION_ID}.jsonl`), [
      { type: 'session_meta', payload: { id: OTHER_SESSION_ID, cwd: '/somewhere/else' } },
    ]);
    await writeJsonl(path.join(codexHome, 'sessions', 'rollout-malformed.jsonl'), []);
    await fs.appendFile(path.join(codexHome, 'sessions', 'rollout-malformed.jsonl'), 'not json\n');

    const result = await findCodexProjectSessions(
      projectRoot,
      settingsFor({ codexHomePath: codexHome }),
    );

    expect(result.sessions).toHaveLength(1);
    expect(result.sessions[0]).toMatchObject({
      resumeTarget: { sessionId: SESSION_ID, workingDirectory: path.resolve(projectRoot) },
      initialPrompt: 'Resume this task',
      totalTokens: 4321,
    });
    expect(result.warnings).toContain('Ignored 1 Codex session(s) belonging to other projects.');
    expect(result.warnings.some((warning) => warning.includes('malformed JSON'))).toBe(true);
  });

  it('warns instead of failing when the Codex home is missing', async () => {
    const result = await findCodexProjectSessions(
      await createRoot(),
      settingsFor({ codexHomePath: path.join(os.tmpdir(), 'skillops-absent-codex-home') }),
    );
    expect(result.sessions).toEqual([]);
    expect(result.warnings[0]).toMatch(/Codex home does not exist/);
  });
});

describe('Claude session discovery', () => {
  it('lists transcripts whose recorded cwd belongs to the project', async () => {
    const claudeHome = await createRoot();
    const projectRoot = await createRoot();
    const projects = path.join(claudeHome, 'projects', 'encoded-project');
    await writeJsonl(path.join(projects, `${SESSION_ID}.jsonl`), [
      {
        type: 'user',
        sessionId: SESSION_ID,
        cwd: projectRoot,
        message: { role: 'user', content: 'Investigate the flaky consumer test' },
      },
      { type: 'user', sessionId: SESSION_ID, cwd: projectRoot, message: { content: 'Follow up' } },
    ]);
    await writeJsonl(path.join(projects, `${OTHER_SESSION_ID}.jsonl`), [
      { type: 'user', sessionId: OTHER_SESSION_ID, cwd: '/elsewhere', message: { content: 'x' } },
    ]);

    const result = await findClaudeProjectSessions(
      projectRoot,
      settingsFor({ claudeHomePath: claudeHome }),
    );

    expect(result.sessions).toHaveLength(1);
    // The task is the latest meaningful prompt, matching Codex session titles.
    expect(result.sessions[0]).toMatchObject({
      resumeTarget: { sessionId: SESSION_ID, workingDirectory: projectRoot },
      initialPrompt: 'Follow up',
    });
    expect(result.warnings).toContain('Ignored 1 Claude session(s) belonging to other projects.');
  });

  it('does not fail the scan when a transcript is malformed', async () => {
    const claudeHome = await createRoot();
    const projectRoot = await createRoot();
    const projects = path.join(claudeHome, 'projects', 'encoded-project');
    await writeJsonl(path.join(projects, `${SESSION_ID}.jsonl`), [
      { type: 'user', sessionId: SESSION_ID, cwd: projectRoot, message: { content: 'Task' } },
    ]);
    await fs.writeFile(path.join(projects, `${OTHER_SESSION_ID}.jsonl`), 'not json\n');

    const result = await findClaudeProjectSessions(
      projectRoot,
      settingsFor({ claudeHomePath: claudeHome }),
    );
    expect(result.sessions.map((session) => session.resumeTarget.sessionId)).toEqual([SESSION_ID]);
  });
});

describe('session search', () => {
  const sessions = [
    codexSession(),
    codexSession({
      resumeTarget: { sessionId: OTHER_SESSION_ID, workingDirectory: '/work/other' },
      initialPrompt: 'Update the release runbook',
      skillNames: ['release-notes'],
    }),
  ];

  it('matches task, skill, session ID, and working directory', () => {
    expect(matchesSessionQuery(sessions[0]!, 'rebalance')).toBe(true);
    expect(matchesSessionQuery(sessions[0]!, 'KAFKA-REVIEW')).toBe(true);
    expect(matchesSessionQuery(sessions[0]!, SESSION_ID.slice(0, 8))).toBe(true);
    expect(matchesSessionQuery(sessions[0]!, '/work/project')).toBe(true);
    expect(matchesSessionQuery(sessions[0]!, 'runbook')).toBe(false);
  });

  it('returns everything for an empty query', () => {
    expect(filterSessions(sessions, '   ')).toHaveLength(2);
    expect(filterSessions(sessions, 'release')).toHaveLength(1);
  });
});

describe('resume commands', () => {
  it('builds the Codex resume command', () => {
    expect(codexResumeCommand(SESSION_ID)).toBe(`codex resume ${SESSION_ID}`);
  });

  it('builds every Claude command variant', () => {
    expect(claudeResumeCommand(SESSION_ID)).toBe(`claude --resume ${SESSION_ID}`);
    expect(claudeContinueCommand()).toBe('claude --continue');
    expect(claudeSessionPickerCommand()).toBe('claude --resume');
    // `claude -n` names a new session; a named session is resumed with --resume <name>.
    expect(claudeNamedSessionCommand(' nightly build ')).toBe("claude --resume 'nightly build'");
    expect(claudeNamedSessionCommand("it's fine")).toBe(`claude --resume 'it'\\''s fine'`);
  });
});
