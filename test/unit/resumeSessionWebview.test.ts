// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaudeSession, CodexSession } from '../../src/sessions/models';
import { ResumeSessionApp } from '../../src/webviews/apps/resumeSession/app';
import { RESUME_SESSION_MESSAGE } from '../../src/webviews/resumeSession/protocol';
import type { ResumeSessionInput } from '../../src/webviews/resumeSession/viewModelMapper';
import {
  DEFAULT_CHOICES,
  sanitizeChoices,
  toResumeSessionViewModel,
} from '../../src/webviews/resumeSession/viewModelMapper';

const SESSION_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_SESSION_ID = '99999999-8888-7777-6666-555555555555';

const codexSession = (overrides: Partial<CodexSession> = {}): CodexSession => ({
  resumeTarget: { sessionId: SESSION_ID, workingDirectory: '/work/project' },
  initialPrompt: 'Review the consumer rebalance path',
  userPrompts: ['Review the consumer rebalance path'],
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

const input = (overrides: Partial<ResumeSessionInput>): ResumeSessionInput => ({
  platform: 'claude',
  operation: 'resume',
  workspaceName: 'demo',
  projectRoot: '/work/project',
  sessions: [],
  warnings: [],
  baseModels: [],
  choices: DEFAULT_CHOICES,
  ...overrides,
});

describe('resume session view model', () => {
  it('orders sessions newest first and renders provider resume commands', () => {
    const model = toResumeSessionViewModel(
      input({
        platform: 'codex',
        sessions: [
          codexSession({ lastModifiedMs: 1, resumeTarget: { sessionId: OTHER_SESSION_ID } }),
          codexSession({ lastModifiedMs: 5 }),
        ],
      }),
    );

    expect(model.sessions.map((session) => session.sessionId)).toEqual([
      SESSION_ID,
      OTHER_SESSION_ID,
    ]);
    expect(model.sessions[0]?.command).toBe(`codex resume ${SESSION_ID}`);
    expect(model.sessions[0]?.tokens).toBe('12,345 tokens');
    expect(model.quickActions).toEqual([]);
    expect(model.emptyMessage).toBeUndefined();
  });

  it('offers Claude shortcuts and an empty message when nothing was found', () => {
    const model = toResumeSessionViewModel(input({ warnings: ['ignored 1'] }));

    expect(model.quickActions.map((action) => action.id)).toEqual(['continue', 'picker', 'named']);
    expect(model.emptyMessage).toBe('No Claude sessions were found for this workspace.');
    expect(model.warnings).toEqual(['ignored 1']);
  });

  it('falls back to the workspace root and a placeholder task summary', () => {
    const [session] = toResumeSessionViewModel(
      input({
        sessions: [
          claudeSession({ resumeTarget: { sessionId: SESSION_ID }, initialPrompt: undefined }),
        ],
      }),
    ).sessions;

    expect(session?.workingDirectory).toBe('/work/project');
    expect(session?.task).toBe('(No task summary recorded)');
    expect(session?.command).toBe(`claude --resume ${SESSION_ID}`);
  });

  it('builds fork commands for the chosen model and access, with fork labels', () => {
    const model = toResumeSessionViewModel(
      input({
        platform: 'codex',
        operation: 'fork',
        projectRoot: '/work/target',
        baseModels: ['gpt-6-sol'],
        choices: { modelName: 'gpt-5', permissionMode: 'readOnly' },
        sessions: [
          codexSession({
            resumeTarget: {
              sessionId: SESSION_ID,
              workingDirectory: '/work/source',
              modelName: 'gpt-5.5',
              forkedFromSessionId: OTHER_SESSION_ID,
            },
          }),
        ],
      }),
    );

    expect(model.sessions[0]?.command).toBe(
      `codex --sandbox read-only --ask-for-approval on-request fork --cd '/work/target' --model 'gpt-5' ${SESSION_ID}`,
    );
    expect(model.sessions[0]?.relation).toEqual({
      kind: 'fork',
      label: 'Fork of 99999999',
      sessionId: OTHER_SESSION_ID,
    });
    expect(model.sessions[0]?.projectName).toBe('source');
    expect(model.modelSuggestions).toEqual(['gpt-6-sol', 'gpt-5.5']);
    expect(model.quickActions).toEqual([]);
    expect(model.emptyMessage).toBeUndefined();
  });

  it('labels a Claude continuation and passes choices to the shortcuts', () => {
    const model = toResumeSessionViewModel(
      input({
        choices: { modelName: 'opus', permissionMode: 'plan' },
        sessions: [
          claudeSession({
            resumeTarget: { sessionId: SESSION_ID, continuedFromSessionId: OTHER_SESSION_ID },
          }),
        ],
      }),
    );

    expect(model.sessions[0]?.relation?.label).toBe('Continued from 99999999');
    expect(model.quickActions[0]?.command).toBe(
      "claude --model 'opus' --permission-mode plan --continue",
    );
  });

  it('drops untrusted choices from the webview', () => {
    expect(
      sanitizeChoices('claude', { modelName: 'x\n; rm', permissionMode: 'fullAccess' }),
    ).toEqual(DEFAULT_CHOICES);
    expect(
      sanitizeChoices('codex', { modelName: ' gpt-5 ', permissionMode: 'fullAccess' }),
    ).toEqual({
      modelName: 'gpt-5',
      permissionMode: 'fullAccess',
    });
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
        input({
          sessions: [
            claudeSession(),
            claudeSession({
              resumeTarget: { sessionId: OTHER_SESSION_ID },
              initialPrompt: 'Fix the producer retries',
              lastModifiedMs: 3,
            }),
          ],
        }),
      ),
    });
    await app.updateComplete;
  });

  it('collapses parse warnings and hides scan notices on a timer or when dismissed', async () => {
    vi.useFakeTimers();
    try {
      const value = toResumeSessionViewModel(
        input({
          warnings: [
            'Line 89: malformed JSON (Unterminated string in JSON)',
            'Line 90: malformed JSON (Unexpected token)',
            'Ignored 138 Codex session(s) belonging to other projects.',
          ],
        }),
      );
      expect(value.warnings).toEqual([
        'Skipped 2 unreadable line(s); a session may still have been writing.',
        'Ignored 138 Codex session(s) belonging to other projects.',
      ]);
      const notice = () => root.querySelector('.message--warning');

      app.handleMessage({
        type: RESUME_SESSION_MESSAGE.loading,
        requestId: 2,
        platformName: 'Codex',
        operation: 'resume',
      });
      app.handleMessage({ type: RESUME_SESSION_MESSAGE.sessions, requestId: 2, value });
      await app.updateComplete;
      expect(notice()?.querySelectorAll('li')).toHaveLength(2);

      vi.advanceTimersByTime(ResumeSessionApp.warningTimeoutMs);
      await app.updateComplete;
      expect(notice()).toBeNull();

      // A model or access change republishes without a new scan: notices stay hidden.
      app.handleMessage({ type: RESUME_SESSION_MESSAGE.sessions, requestId: 2, value });
      await app.updateComplete;
      expect(notice()).toBeNull();

      app.handleMessage({
        type: RESUME_SESSION_MESSAGE.loading,
        requestId: 2,
        platformName: 'Codex',
        operation: 'resume',
      });
      app.handleMessage({ type: RESUME_SESSION_MESSAGE.sessions, requestId: 3, value });
      await app.updateComplete;
      (root.querySelector('.dismiss') as HTMLButtonElement).click();
      await app.updateComplete;
      expect(notice()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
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
      type: RESUME_SESSION_MESSAGE.launch,
      sessionId: OTHER_SESSION_ID,
    });

    copy?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.copySessionId,
      sessionId: OTHER_SESSION_ID,
    });
  });

  it('sends a new access choice to the extension', () => {
    const select = root.querySelector<HTMLSelectElement>('select[name="permissionMode"]')!;
    select.value = 'plan';
    select.dispatchEvent(new Event('change'));

    expect(postMessage).toHaveBeenLastCalledWith({
      type: RESUME_SESSION_MESSAGE.choices,
      choices: { modelName: '', permissionMode: 'plan' },
    });
    expect(root.querySelectorAll('select[name="permissionMode"] option').length).toBe(7);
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
