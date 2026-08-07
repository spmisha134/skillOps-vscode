// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CopySkillsApp } from '../../src/webviews/apps/copySkills/app';
import { COPY_SKILLS_MESSAGE } from '../../src/webviews/copySkills/protocol';

const PLATFORMS = [
  { id: 'codex', displayName: 'Codex', skillsDirectory: '.agents/skills' },
  { id: 'claude', displayName: 'Claude', skillsDirectory: '.claude/skills' },
  { id: 'gemini', displayName: 'Gemini', skillsDirectory: '.gemini/skills' },
] as const;

describe('Copy Skills webview', () => {
  let root: HTMLElement;
  let app: CopySkillsApp;
  let postMessage: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    if (customElements.get('skillops-copy-skills') == null) {
      customElements.define('skillops-copy-skills', CopySkillsApp);
    }
    document.body.replaceChildren();
    root = document.createElement('skillops-copy-skills');
    document.body.append(root);
    app = root as CopySkillsApp;
    postMessage = vi.fn();
    app.start({ postMessage });
    app.handleMessage({
      type: COPY_SKILLS_MESSAGE.initialize,
      workspaceName: 'demo',
      platforms: PLATFORMS,
    });
    app.handleMessage({
      type: COPY_SKILLS_MESSAGE.skills,
      platform: 'codex',
      skills: [
        { folderName: 'kafka-review', displayName: 'Kafka review', isValid: true },
        { folderName: 'broken', isValid: false, issue: 'SKILL.md is required.' },
      ],
    });
    await app.updateComplete;
  });

  it('uses separate CSP-protected assets', () => {
    const html = readFileSync('src/webviews/apps/copySkills/index.html', 'utf8');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('href="{{STYLESHEET_URI}}"');
    expect(html).toContain('src="{{SCRIPT_URI}}"');
    expect(html).not.toContain('<style');
  });

  it('requests the source platform skills on the first render', () => {
    expect(postMessage).toHaveBeenCalledWith({
      type: COPY_SKILLS_MESSAGE.loadSkills,
      platform: 'codex',
    });
  });

  it('renders a dedicated screen with source, target, and conflict controls', () => {
    expect(root.querySelector('h1')?.textContent).toBe('Copy Skills');
    expect(root.querySelector<HTMLSelectElement>('select[name="sourcePlatform"]')).not.toBeNull();
    expect(root.querySelector<HTMLSelectElement>('select[name="targetPlatform"]')).not.toBeNull();
    expect(root.querySelectorAll('input[name="conflictPolicy"]').length).toBe(4);
    expect(root.querySelectorAll('.skill').length).toBe(2);
  });

  it('keeps invalid source skills visible but unselectable', () => {
    const checkboxes = [
      ...root.querySelectorAll<HTMLInputElement>('.skill input[type="checkbox"]'),
    ];
    expect(checkboxes[1]?.disabled).toBe(true);
    expect(root.querySelector('.skill--invalid')?.textContent).toContain('SKILL.md is required.');
  });

  it('submits the selected skills with the chosen target and policy', async () => {
    root.querySelector<HTMLButtonElement>('.list-header button')?.click();
    await app.updateComplete;
    root.querySelector<HTMLButtonElement>('.actions button')?.click();

    expect(postMessage).toHaveBeenLastCalledWith({
      type: COPY_SKILLS_MESSAGE.submit,
      value: {
        sourcePlatform: 'codex',
        targetPlatform: 'claude',
        skillNames: ['kafka-review'],
        conflictPolicy: 'ask',
      },
    });
  });

  it('resolves an ask conflict inside the panel instead of a quick pick', async () => {
    app.handleMessage({
      type: COPY_SKILLS_MESSAGE.conflict,
      sourceName: 'kafka-review',
      targetPath: '/repo/.claude/skills/kafka-review',
    });
    await app.updateComplete;

    const dialog = root.querySelector('.dialog');
    expect(dialog?.textContent).toContain('/repo/.claude/skills/kafka-review');
    const actions = [
      ...(dialog?.querySelectorAll<HTMLButtonElement>('.dialog__actions button') ?? []),
    ];
    expect(actions.map((button) => button.textContent?.trim())).toEqual([
      'Replace',
      'Skip',
      'Cancel',
    ]);
    actions[0]?.click();

    expect(postMessage).toHaveBeenLastCalledWith({
      type: COPY_SKILLS_MESSAGE.resolveConflict,
      value: { policy: 'replace' },
    });
  });

  it('leaves no result banner behind once a copy finishes', async () => {
    app.handleMessage({
      type: COPY_SKILLS_MESSAGE.busy,
      message: 'Copying 1 skill(s) to Claude…',
    });
    await app.updateComplete;

    app.handleMessage({ type: COPY_SKILLS_MESSAGE.result });
    await app.updateComplete;

    expect(root.querySelector('.message--success')).toBeNull();
    expect(root.querySelector('.dialog')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.actions button')?.disabled).toBe(true);
  });
});
