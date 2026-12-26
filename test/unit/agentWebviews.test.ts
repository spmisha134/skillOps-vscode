// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AGENT_SETTINGS_MESSAGE } from '../../src/webviews/agentSettings/protocol';
import { AgentSettingsApp } from '../../src/webviews/apps/agentSettings/app';
import { MemoryExplorerApp } from '../../src/webviews/apps/memoryExplorer/app';
import { MEMORY_EXPLORER_MESSAGE } from '../../src/webviews/memoryExplorer/protocol';
import { defaultFilters } from '../../src/webviews/memoryExplorer/viewModelMapper';

const mount = <T extends HTMLElement>(tag: string, ctor: CustomElementConstructor): T => {
  if (customElements.get(tag) == null) customElements.define(tag, ctor);
  document.body.innerHTML = `<${tag}></${tag}>`;
  return document.querySelector(tag) as T;
};

describe('Memory Explorer webview', () => {
  let app: MemoryExplorerApp;
  let postMessage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    app = mount<MemoryExplorerApp>('skillops-memory-explorer', MemoryExplorerApp);
    postMessage = vi.fn();
    app.start({ postMessage });
  });

  it('renders memories, selects rows, and opens only by id', async () => {
    app.handleMessage({
      type: MEMORY_EXPLORER_MESSAGE.state,
      value: {
        filters: defaultFilters('claude'),
        rows: [
          {
            id: 'a',
            agent: 'Claude Code',
            name: 'Style',
            project: 'demo',
            scope: 'Project',
            modified: 'today',
          },
          {
            id: 'b',
            agent: 'Claude Code',
            name: 'Build',
            project: 'demo',
            scope: 'Project',
            modified: 'today',
          },
        ],
        selectedId: 'a',
        preview: {
          title: 'Style',
          details: ['Claude Code', 'Project'],
          source: '~/.claude/projects/demo/memory/style.md',
          excerpts: [{ topic: 'Commits', guidance: 'Never add trailers.' }],
        },
        status: '2 local memories found. Read-only.',
        warnings: ['One store was unreadable.'],
      },
    });
    await app.updateComplete;

    expect(postMessage).toHaveBeenCalledWith({ type: MEMORY_EXPLORER_MESSAGE.ready });
    expect(app.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(app.querySelector('.status')?.getAttribute('title')).toBe('One store was unreadable.');
    expect(app.querySelector('.guidance')?.textContent).toContain('Never add trailers.');
    (app.querySelectorAll('tbody tr')[1] as HTMLElement).click();
    expect(postMessage).toHaveBeenLastCalledWith({ type: MEMORY_EXPLORER_MESSAGE.select, id: 'b' });
    const open = [...app.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Open Source'),
    );
    open?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: MEMORY_EXPLORER_MESSAGE.openSource,
      id: 'a',
    });
    (app.querySelector('select[name="scope"]') as HTMLSelectElement).value = 'global';
    app.querySelector('select[name="scope"]')?.dispatchEvent(new Event('change'));
    expect(postMessage).toHaveBeenLastCalledWith({
      type: MEMORY_EXPLORER_MESSAGE.filter,
      filters: { ...defaultFilters('claude'), scope: 'global' },
    });
  });
});

describe('Agent Settings webview', () => {
  it('renders the overview and sends actions', async () => {
    const app = mount<AgentSettingsApp>('skillops-agent-settings', AgentSettingsApp);
    const postMessage = vi.fn();
    app.start({ postMessage });
    app.handleMessage({
      type: AGENT_SETTINGS_MESSAGE.state,
      value: {
        rows: [
          {
            agent: 'codex',
            name: 'Codex CLI',
            status: 'Available',
            version: '1.0',
            configuration: 'instructions',
            protection: 'No recognized restriction rules detected',
          },
          {
            agent: 'claude',
            name: 'Claude Code',
            status: 'Not installed',
            version: '—',
            configuration: 'No supported configuration detected',
            protection: 'No recognized restriction rules detected',
          },
        ],
        selected: 'codex',
        details: {
          heading: 'Codex CLI — Available (1.0)',
          configuration: 'instructions',
          restrictions: 'No recognized restriction rules detected',
          sources: [{ scope: 'Current project', path: 'AGENTS.md', summary: '10 bytes' }],
          warnings: [],
          canOpenSource: true,
        },
      },
    });
    await app.updateComplete;

    expect(app.querySelector('.details h2')?.textContent).toBe('Codex CLI — Available (1.0)');
    (app.querySelectorAll('tbody tr')[1] as HTMLElement).click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: AGENT_SETTINGS_MESSAGE.select,
      agent: 'claude',
    });
    const button = (label: string) =>
      [...app.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    button('Safety Rules…')?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: AGENT_SETTINGS_MESSAGE.action,
      action: 'safetyRules',
    });
    button('Revert Last SkillOps Change')?.click();
    expect(postMessage).toHaveBeenLastCalledWith({
      type: AGENT_SETTINGS_MESSAGE.action,
      action: 'revert',
    });
  });
});
