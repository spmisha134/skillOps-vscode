// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SkillCreationApp } from '../../src/webviews/apps/skillCreation/app';
import { SKILL_CREATION_MESSAGE } from '../../src/webviews/skillCreation/protocol';

describe('Skill Creation webview', () => {
  let root: HTMLElement;
  let app: SkillCreationApp;
  let postMessage: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    if (customElements.get('skillops-skill-creation') == null) {
      customElements.define('skillops-skill-creation', SkillCreationApp);
    }
    document.body.replaceChildren();
    root = document.createElement('skillops-skill-creation');
    document.body.append(root);
    app = root as SkillCreationApp;
    postMessage = vi.fn();
    app.start({ postMessage });
    app.handleMessage({
      type: SKILL_CREATION_MESSAGE.initialize,
      platform: 'codex',
      platformName: 'Codex',
      workspaceName: 'demo',
    });
    await app.updateComplete;
  });

  it('uses separate CSP-protected assets', () => {
    const html = readFileSync('src/webviews/apps/skillCreation/index.html', 'utf8');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('href="{{STYLESHEET_URI}}"');
    expect(html).toContain('src="{{SCRIPT_URI}}"');
    expect(html).not.toContain('<style');
  });

  it('renders the IntelliJ creation fields with optional folders selected', () => {
    expect(root.querySelector<HTMLInputElement>('input[name="name"]')).not.toBeNull();
    expect(root.querySelector<HTMLTextAreaElement>('textarea[name="description"]')).not.toBeNull();
    expect(root.querySelector<HTMLInputElement>('input[name="scripts"]')?.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('input[name="assets"]')?.checked).toBe(true);
  });

  it('submits a normalized, typed definition request', () => {
    const name = root.querySelector<HTMLInputElement>('input[name="name"]')!;
    const description = root.querySelector<HTMLTextAreaElement>('textarea[name="description"]')!;
    name.value = 'My Skill';
    description.value = 'Helps with a focused task.';
    root.querySelector('form')?.dispatchEvent(new SubmitEvent('submit'));
    expect(postMessage).toHaveBeenLastCalledWith({
      type: SKILL_CREATION_MESSAGE.submit,
      value: {
        name: 'My Skill',
        description: 'Helps with a focused task.',
        createScriptsDirectory: true,
        createAssetsDirectory: true,
      },
    });
  });

  it('automatically hides a named success message after five seconds', async () => {
    vi.useFakeTimers();
    try {
      app.handleMessage({
        type: SKILL_CREATION_MESSAGE.created,
        message: 'Codex skill "my-skill" created successfully.',
      });
      await app.updateComplete;

      expect(root.querySelector('.message--success')?.textContent).toBe(
        'Codex skill "my-skill" created successfully.',
      );

      vi.advanceTimersByTime(5_000);
      await app.updateComplete;

      expect(root.querySelector('.message--success')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
