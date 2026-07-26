// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RunInsightsApp } from '../../src/webviews/apps/runInsights/app';
import type { RunInsightsViewModel } from '../../src/webviews/runInsights/protocol';
import { RUN_INSIGHTS_MESSAGE } from '../../src/webviews/runInsights/protocol';

const report: RunInsightsViewModel = {
  warnings: ['<img src=x onerror=alert(1)>'],
  runs: [
    {
      id: '0',
      skillNames: ['No skill'],
      updated: '2026-07-24T10:00:00',
      command: '<script>alert(1)</script>',
      tokens: [{ label: 'Total', value: '125' }],
      efficiency: [{ label: 'Searches', value: '0' }],
      notes: [{ warning: 'No token usage event', advice: 'Wait for completion.' }],
    },
  ],
};

describe('Run Insights webview', () => {
  let root: HTMLElement;
  let postMessage: ReturnType<typeof vi.fn>;
  let app: RunInsightsApp;

  beforeEach(() => {
    if (customElements.get('skillops-run-insights') == null) {
      customElements.define('skillops-run-insights', RunInsightsApp);
    }
    document.body.replaceChildren();
    const refresh = document.createElement('button');
    refresh.id = 'refresh';
    document.body.append(refresh);
    root = document.createElement('skillops-run-insights');
    document.body.append(root);
    postMessage = vi.fn();
    app = root as RunInsightsApp;
    app.start({ postMessage });
  });

  it('keeps the document, styles, and browser code in separate assets', () => {
    const html = readFileSync('src/webviews/apps/runInsights/index.html', 'utf8');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('href="{{STYLESHEET_URI}}"');
    expect(html).toContain('src="{{SCRIPT_URI}}"');
    expect(html).toContain('src="{{ICON_URI}}"');
    expect(html).toContain('src="{{DARK_ICON_URI}}"');
    expect(html).toContain('img-src {{CSP_SOURCE}}');
    expect(html).not.toContain('<style');
    expect(html).not.toContain('innerHTML');
    expect(html).not.toContain('Loading Codex sessions');
  });

  it('requests initial data and manual refreshes', () => {
    expect(postMessage).toHaveBeenCalledWith({ type: RUN_INSIGHTS_MESSAGE.ready });
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.report, requestId: 1, value: report });
    app.requestRefresh();
    expect(postMessage).toHaveBeenCalledWith({ type: RUN_INSIGHTS_MESSAGE.refresh });
  });

  it('renders reports and keeps untrusted values as text', async () => {
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.report, requestId: 1, value: report });
    await app.updateComplete;
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(root.textContent).toContain('<script>alert(1)</script>');
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelectorAll('select')).toHaveLength(2);
    expect(root.querySelector('.overview')).not.toBeNull();
    expect(root.querySelectorAll('.metric')).toHaveLength(2);
  });

  it('renders loading, empty, and error states', async () => {
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.loading, requestId: 1 });
    await app.updateComplete;
    expect(root.textContent).toContain('Loading Codex run insights');
    expect(root.getAttribute('aria-busy')).toBe('');
    expect((document.getElementById('refresh') as HTMLButtonElement).disabled).toBe(true);

    app.handleMessage({
      type: RUN_INSIGHTS_MESSAGE.report,
      requestId: 1,
      value: { warnings: [], runs: [], emptyMessage: 'No sessions.' },
    });
    await app.updateComplete;
    expect(root.querySelector('.state-card--empty')?.textContent).toContain('No Codex sessions');
    expect(root.hasAttribute('aria-busy')).toBe(false);
    expect((document.getElementById('refresh') as HTMLButtonElement).disabled).toBe(false);

    app.handleMessage({
      type: RUN_INSIGHTS_MESSAGE.error,
      requestId: 1,
      message: 'Could not load.',
    });
    await app.updateComplete;
    expect(root.querySelector('.state-card--error')?.textContent).toContain('Could not load.');
    expect(root.querySelector('.state-card--error')?.getAttribute('role')).toBe('alert');
    expect(root.hasAttribute('aria-busy')).toBe(false);
    expect((document.getElementById('refresh') as HTMLButtonElement).disabled).toBe(false);
  });

  it('returns to loading on refresh and ignores stale lifecycle messages', async () => {
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.report, requestId: 2, value: report });
    await app.updateComplete;

    app.requestRefresh();
    await app.updateComplete;
    expect(root.querySelector('.loading-state')).not.toBeNull();
    expect(root.querySelector('.overview')).toBeNull();
    expect((document.getElementById('refresh') as HTMLButtonElement).disabled).toBe(true);

    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.report, requestId: 3, value: report });
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.loading, requestId: 2 });
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.loading, requestId: 3 });
    await app.updateComplete;

    expect(root.querySelector('.loading-state')).toBeNull();
    expect(root.querySelector('.overview')).not.toBeNull();
    expect((document.getElementById('refresh') as HTMLButtonElement).disabled).toBe(false);
  });

  it('preserves the selected skill and run across refreshed reports', async () => {
    const refreshed: RunInsightsViewModel = {
      warnings: [],
      runs: [
        report.runs[0]!,
        {
          ...report.runs[0]!,
          id: '1',
          skillNames: ['reviewing'],
          updated: '2026-07-24T11:00:00',
        },
        {
          ...report.runs[0]!,
          id: '2',
          skillNames: ['reviewing'],
          updated: '2026-07-24T12:00:00',
        },
      ],
    };
    app.handleMessage({ type: RUN_INSIGHTS_MESSAGE.report, requestId: 1, value: refreshed });
    await app.updateComplete;
    const skillSelect = root.querySelectorAll('select')[0]!;
    skillSelect.value = 'reviewing';
    skillSelect.dispatchEvent(new Event('change'));
    await app.updateComplete;
    const runSelect = root.querySelectorAll('select')[1]!;
    runSelect.value = '2';
    runSelect.dispatchEvent(new Event('change'));
    await app.updateComplete;

    app.handleMessage({
      type: RUN_INSIGHTS_MESSAGE.report,
      requestId: 2,
      value: { ...refreshed, warnings: ['Refreshed'] },
    });
    await app.updateComplete;
    expect(root.querySelectorAll('select')[0]?.value).toBe('reviewing');
    expect(root.querySelectorAll('select')[1]?.value).toBe('2');
  });
});
