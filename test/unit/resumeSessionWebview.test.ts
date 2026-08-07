// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaudeSession, CodexSession } from '../../src/sessions/models';
import { ResumeSessionApp } from '../../src/webviews/apps/resumeSession/app';
import { RESUME_SESSION_MESSAGE } from '../../src/webviews/resumeSession/protocol';
import { toResumeSessionViewModel } from '../../src/webviews/resumeSession/viewModelMapper';

const SESSION_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_SESSION_ID = '99999999-8888-7777-6666-555555555555';

const codexSession = (overrides: Partial<CodexSession> = {}): CodexSession => ({
  resumeTarget: { sessionId: SESSION_ID, workingDirectory: '/work/project' },
  initialPrompt: 'Review the consumer rebalance path',
  skillNames: ['kafka-review'],
  lastModifiedMs: 2,
  sessionPath: '/sessions/a.jsonl',
  totalTokens: 12_345,
  ...overrides,
});

const claudeSession = (overrides: Partial<ClaudeSession> = {}): ClaudeSession => ({
  resumeTarget: { sessionId: SESSION_ID, workingDirectory: '/work/project' },
  initialPrompt: 'Explain the retry policy',
  skillNames: [],
  lastModifiedMs: 1,
  sessionPath: '/sessions/b.jsonl',
  ...overrides,
});

describe('resume session view model', () => {
  it('orders sessions newest first and renders provider resume commands', () => {
    const model = toResumeSessionViewModel(
      'codex',
      'demo',
      '/work/project',
      [
        codexSession({ lastModifiedMs: 1, resumeTarget: { sessionId: OTHER_SESSION_ID } }),
        codexSession({ lastModifiedMs: 5 }),
      ],
      [],
    );

    expect(model.sessions.map((session) => session.sessionId)).toEqual([
      SESSION_ID,
      OTHER_SESSION_ID,
    ]);
    expect(model.sessions[0]?.resumeCommand).toBe(`codex resume ${SESSION_ID}`);
    expect(model.sessions[0]?.tokens).toBe('12,345 tokens');
    expect(model.quickActions).toEqual([]);
    expect(model.emptyMessage).toBeUndefined();
  });

  it('offers Claude shortcuts and an empty message when nothing was found', () => {
    const model = toResumeSessionViewModel('claude', 'demo', '/work/project', [], ['ignored 1']);

    expect(model.quickActions.map((action) => action.id)).toEqual(['continue', 'picker', 'named']);
    expect(model.emptyMessage).toBe('No Claude sessions were found for this workspace.');
    expect(model.warnings).toEqual(['ignored 1']);
  });

  it('falls back to the workspace root and a placeholder task summary', () => {
    const [session] = toResumeSessionViewModel(
      'claude',
      'demo',
      '/work/project',
      [claudeSession({ resumeTarget: { sessionId: SESSION_ID }, initialPrompt: undefined })],
      [],
    ).sessions;

    expect(session?.workingDirectory).toBe('/work/project');
    expect(session?.task).toBe('(No task summary recorded)');
    expect(session?.resumeCommand).toBe(`claude --resume ${SESSION_ID}`);
  });
});

describe('Resume Session webview', () => {
  let root: HTMLElement;
  let app: ResumeSessionApp;
  let postMessage: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    if (customElements.get('skillops-resume-session') == null) {
      customElements.define('skillops-resume-session', ResumeSessionApp);
    }
    document.body.replaceChildren();
    root = document.createElement('skillops-resume-session');
    document.body.append(root);
    app = root as ResumeSessionApp;
    postMessage = vi.fn();
    app.start({ postMessage });
    app.handleMessage({
      type: RESUME_SESSION_MESSAGE.sessions,
      requestId: 1,
      value: toResumeSessionViewModel(
        'claude',
        'demo',
        '/work/project',
        [
          claudeSession(),
          claudeSession({
            resumeTarget: { sessionId: OTHER_SESSION_ID },
            initialPrompt: 'Fix the producer retries',
            lastModifiedMs: 3,
          }),
        ],
        [],
      ),
    });
    await app.updateComplete;
  });

  it('uses separate CSP-protected assets', () => {
    const html = readFileSync('src/webviews/apps/resumeSession/index.html', 'utf8');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('href="{{STYLESHEET_URI}}"');
    expect(html).toContain('src="{{SCRIPT_URI}}"');
    expect(html).not.toContain('<style');
  });

  it('renders a dedicated screen listing every discovered session', () => {
    expect(root.querySelector('h1')?.textContent).toBe('Resume Claude Session');
    expect(root.querySelectorAll('.session').length).toBe(2);
    expect(root.querySelectorAll('.quick-action').length).toBe(3);
  });

  it('filters sessions in place without a quick pick', async () => {
    const search = root.querySelector<HTMLInputElement>('input[name="query"]')!;
    search.value = 'producer';
    search.dispatchEvent(new Event('input'));
    await app.updateComplete;

    expect(root.querySelectorAll('.session').length).toBe(1);
    expect(root.querySelector('.session__task')?.textContent).toContain('Fix the producer retries');
  });

  it('resumes and copies the selected session by ID', () => {
    const [resume, copy] = [
      ...root.querySelectorAll<HTMLButtonElement>('.session:first-child .session__actions button'),
    ];
    resume?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.resume,
      sessionId: OTHER_SESSION_ID,
    });

    copy?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.copySessionId,
      sessionId: OTHER_SESSION_ID,
    });
  });

  it('runs a Claude shortcut and a named session from the panel', async () => {
    root.querySelector<HTMLButtonElement>('.quick-action--button')?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.quickAction,
      action: 'continue',
    });

    const name = root.querySelector<HTMLInputElement>('input[name="sessionName"]')!;
    name.value = 'rebalance';
    name.dispatchEvent(new Event('input'));
    await app.updateComplete;
    root.querySelector<HTMLButtonElement>('.quick-action__named button')?.click();

    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.quickAction,
      action: 'named',
      name: 'rebalance',
    });
  });
});
