import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { InsightsSettings } from '../../src/insights/models/settings';
import { normalizeSettings } from '../../src/insights/settings/insightsSettings';
import {
  findClaudeForkableSessions,
  findClaudeProjectSessions,
} from '../../src/sessions/claudeSessionService';
import {
  findCodexForkableSessions,
  findCodexProjectSessions,
} from '../../src/sessions/codexSessionService';
import {
  claudeNewSessionPermissionOptions,
  claudePermissionOptions,
  codexNewSessionPermissionOptions,
} from '../../src/sessions/permissions';
import {
  claudeForkCommand,
  claudeNewSessionCommand,
  claudeResumeCommand,
  codexForkCommand,
  codexNewSessionCommand,
  codexResumeCommand,
} from '../../src/sessions/resumeCommands';

const FORK_ID = '01a20c89-7452-71e0-bca9-de49c5dc479e';
const PARENT_ID = '019faa82-a684-7282-a594-d9213a2c542b';
const CLAUDE_PARENT = '55555555-5555-4555-8555-555555555555';
const CLAUDE_FORK = '66666666-6666-4666-8666-666666666666';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skillops-parity-'));
  roots.push(root);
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

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe('Codex forks and subagents', () => {
  it('lists a forked rollout in its own project, labelled, and resumable by its own ID', async () => {
    const codexHome = await createRoot();
    const forkProject = await createRoot();
    const parentProject = await createRoot();
    // Shape of a real forked rollout: its own session_meta, then the parent's, then copied history.
    await writeJsonl(path.join(codexHome, 'sessions', `rollout-fork-${FORK_ID}.jsonl`), [
      {
        type: 'session_meta',
        payload: { id: FORK_ID, forked_from_id: PARENT_ID, cwd: forkProject, source: 'vscode' },
      },
      { type: 'session_meta', payload: { id: PARENT_ID, cwd: parentProject, source: 'cli' } },
      { type: 'turn_context', payload: { cwd: parentProject } },
      { type: 'event_msg', payload: { type: 'user_message', message: 'Add token usage' } },
    ]);
    const settings = settingsFor({ codexHomePath: codexHome });

    const inFork = await findCodexProjectSessions(forkProject, settings);
    const inParent = await findCodexProjectSessions(parentProject, settings);

    expect(inFork.sessions).toHaveLength(1);
    expect(inFork.sessions[0]?.resumeTarget).toMatchObject({
      sessionId: FORK_ID,
      workingDirectory: path.resolve(forkProject),
      forkedFromSessionId: PARENT_ID,
    });
    expect(inParent.sessions).toHaveLength(0);
  });

  it('hides subagent rollouts and Codex-injected prompts, titling by the latest prompt', async () => {
    const codexHome = await createRoot();
    const project = await createRoot();
    const mainId = '519cb301-f5cf-76c0-a1db-8ef3580d7800';
    await writeJsonl(path.join(codexHome, 'sessions', 'rollout-subagent.jsonl'), [
      {
        type: 'session_meta',
        payload: {
          id: '419cb301-f5cf-76c0-a1db-8ef3580d7800',
          cwd: project,
          source: { subagent: { thread_spawn: { parent_thread_id: mainId } } },
        },
      },
    ]);
    const userItem = (text: string) => ({
      type: 'response_item',
      payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] },
    });
    await writeJsonl(path.join(codexHome, 'sessions', 'rollout-main.jsonl'), [
      { type: 'session_meta', payload: { id: mainId, cwd: project, source: 'cli' } },
      { type: 'event_msg', payload: { type: 'user_message', message: 'Plan the parser' } },
      { type: 'event_msg', payload: { type: 'user_message', message: '[Image #1] is it spam?' } },
      userItem('<skill> <name>implement-spec</name> <path>/repo/SKILL.md</path> </skill>'),
      userItem('<turn_aborted> The user interrupted the previous turn. </turn_aborted>'),
      userItem(
        '<codex_internal_context source="daemon_recovery"> Restarted. </codex_internal_context>',
      ),
    ]);

    const result = await findCodexProjectSessions(
      project,
      settingsFor({ codexHomePath: codexHome }),
    );

    expect(result.sessions).toHaveLength(1);
    expect(result.sessions[0]?.userPrompts).toEqual(['Plan the parser', 'is it spam?']);
    expect(result.sessions[0]?.initialPrompt).toBe('is it spam?');
    expect(result.warnings).toContain(
      'Hid 1 Codex subagent session(s); open their parent session instead.',
    );
  });

  it('finds fork sources from every project', async () => {
    const codexHome = await createRoot();
    const target = await createRoot();
    const source = await createRoot();
    await writeJsonl(path.join(codexHome, 'sessions', 'rollout-source.jsonl'), [
      { type: 'session_meta', payload: { id: PARENT_ID, cwd: source } },
    ]);

    const result = await findCodexForkableSessions(
      target,
      settingsFor({ codexHomePath: codexHome }),
    );

    expect(result.sessions.map((session) => session.resumeTarget.sessionId)).toEqual([PARENT_ID]);
  });
});

describe('Claude continuations and agent-added text', () => {
  it('resumes a transcript by its file ID and notes the session it continues', async () => {
    const claudeHome = await createRoot();
    const project = await createRoot();
    await writeJsonl(path.join(claudeHome, 'projects', 'key', `${CLAUDE_FORK}.jsonl`), [
      {
        type: 'user',
        sessionId: CLAUDE_PARENT,
        cwd: project,
        message: { content: 'Plan guest mode' },
      },
      {
        type: 'user',
        sessionId: CLAUDE_FORK,
        cwd: project,
        message: { content: 'Try the other approach' },
      },
    ]);

    const [session] = (
      await findClaudeProjectSessions(project, settingsFor({ claudeHomePath: claudeHome }))
    ).sessions;

    expect(session?.resumeTarget.sessionId).toBe(CLAUDE_FORK);
    expect(session?.resumeTarget.continuedFromSessionId).toBe(CLAUDE_PARENT);
    expect(session?.resumeTarget.forkedFromSessionId).toBeUndefined();
  });

  it('ignores harness messages but keeps text sent with a reminder', async () => {
    const claudeHome = await createRoot();
    const project = await createRoot();
    const id = '77777777-7777-4777-8777-777777777777';
    const user = (content: unknown, extra: Record<string, unknown> = {}) => ({
      type: 'user',
      sessionId: id,
      cwd: project,
      message: { content },
      ...extra,
    });
    await writeJsonl(path.join(claudeHome, 'projects', 'key', `${id}.jsonl`), [
      user([
        { type: 'text', text: '<system-reminder>internal</system-reminder>' },
        { type: 'text', text: 'Fix the slow image upload' },
      ]),
      user('<task-notification><task-id>b1</task-id></task-notification>'),
      user('[Request interrupted by user]'),
      user('This session is being continued from a previous conversation', {
        isCompactSummary: true,
      }),
      user('<bash-input>ls</bash-input>'),
    ]);

    const [session] = (
      await findClaudeProjectSessions(project, settingsFor({ claudeHomePath: claudeHome }))
    ).sessions;

    expect(session?.initialPrompt).toBe('Fix the slow image upload');
    expect(session?.resumeTarget.continuedFromSessionId).toBeUndefined();
  });

  it('finds fork sources from every project', async () => {
    const claudeHome = await createRoot();
    const target = await createRoot();
    await writeJsonl(path.join(claudeHome, 'projects', 'other', `${CLAUDE_PARENT}.jsonl`), [
      { type: 'user', sessionId: CLAUDE_PARENT, cwd: '/elsewhere', message: { content: 'x' } },
    ]);

    const result = await findClaudeForkableSessions(
      target,
      settingsFor({ claudeHomePath: claudeHome }),
    );

    expect(result.sessions.map((session) => session.resumeTarget.sessionId)).toEqual([
      CLAUDE_PARENT,
    ]);
  });
});

describe('session commands with model and access', () => {
  it('builds Codex new, resume, and fork commands', () => {
    expect(codexNewSessionCommand()).toBe('codex');
    expect(codexNewSessionCommand('gpt-6-sol', 'autoReview')).toBe(
      "codex --approve-for-me --model 'gpt-6-sol'",
    );
    expect(codexResumeCommand(PARENT_ID, 'gpt-5', 'readOnly')).toBe(
      `codex --sandbox read-only --ask-for-approval on-request resume --model 'gpt-5' ${PARENT_ID}`,
    );
    expect(codexForkCommand(PARENT_ID, '/work/target')).toBe(
      `codex fork --cd '/work/target' ${PARENT_ID}`,
    );
  });

  it('builds Claude new, resume, and fork commands', () => {
    expect(claudeNewSessionCommand()).toBe('claude');
    expect(claudeNewSessionCommand('sonnet', 'plan')).toBe(
      "claude --model 'sonnet' --permission-mode plan",
    );
    expect(claudeResumeCommand(CLAUDE_PARENT, undefined, 'acceptEdits')).toBe(
      `claude --permission-mode acceptEdits --resume ${CLAUDE_PARENT}`,
    );
    expect(claudeForkCommand(CLAUDE_PARENT)).toBe(
      `claude --resume ${CLAUDE_PARENT} --fork-session`,
    );
  });

  it('refuses session IDs that are not UUIDs', () => {
    expect(() => claudeResumeCommand('abc; rm -rf ~')).toThrow('Invalid Claude session ID.');
    expect(() => claudeForkCommand('../x')).toThrow('Invalid Claude session ID.');
    expect(() => codexResumeCommand('$(whoami)')).toThrow('Invalid Codex session ID.');
  });

  it('starts new sessions with the agent defaults', () => {
    expect(codexNewSessionPermissionOptions[0]?.label).toBe('Use Codex defaults');
    expect(claudeNewSessionPermissionOptions[0]?.label).toBe('Use Claude defaults');
    expect(claudePermissionOptions[0]?.label).toBe('Continue with saved settings');
    expect(claudeNewSessionPermissionOptions).toHaveLength(claudePermissionOptions.length);
  });
});

describe('Codex model catalog', () => {
  it('lists visible models from the local cache in provider order', async () => {
    const { loadCodexModelCatalog } = await import('../../src/sessions/sessionModels');
    const codexHome = await createRoot();
    await fs.writeFile(
      path.join(codexHome, 'models_cache.json'),
      JSON.stringify({
        models: [
          { slug: 'gpt-6-sol', visibility: 'list' },
          { slug: 'internal-only', visibility: 'hide' },
          { slug: 'gpt-5' },
          { slug: 'gpt-6-sol' },
        ],
      }),
    );

    expect(await loadCodexModelCatalog(codexHome)).toEqual({
      modelNames: ['gpt-6-sol', 'gpt-5'],
      fromLocalCache: true,
    });
  });

  it('falls back to built-in models without a cache', async () => {
    const { loadCodexModelCatalog } = await import('../../src/sessions/sessionModels');
    const catalog = await loadCodexModelCatalog(await createRoot());

    expect(catalog.fromLocalCache).toBe(false);
    expect(catalog.modelNames).toEqual(['gpt-5-codex', 'gpt-5']);
  });
});

describe('new session plan', () => {
  it('previews the exact command for every access option', async () => {
    const { newSessionCommand, newSessionPermissionOptions } =
      await import('../../src/sessions/newSessionPlan');

    expect(newSessionPermissionOptions('codex').map((option) => option.label)).toEqual([
      'Use Codex defaults',
      'Edit project; ask for extra access',
      'Edit project; review extra access automatically',
      'Inspect only; do not edit project',
      'Unrestricted access; no confirmations (dangerous)',
    ]);
    expect(newSessionCommand('codex', undefined, 'restore')).toBe('codex');
    expect(newSessionCommand('claude', 'opus', 'bypassPermissions')).toBe(
      "claude --model 'opus' --dangerously-skip-permissions",
    );
  });
});
