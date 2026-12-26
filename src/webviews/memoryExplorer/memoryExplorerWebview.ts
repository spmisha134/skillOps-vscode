import os from 'node:os';
import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, window } from 'vscode';
import { normalizeSettings } from '../../insights/settings/insightsSettings';
import { readInsightsSettings } from '../../insights/settings/vscodeInsightsSettings';
import { discoverMemories } from '../../memory/memoryExplorerService';
import type { MemoryDiscoveryResult, MemoryProvider } from '../../memory/models';
import { renderWebviewHtml } from '../webviewHtml';
import type {
  MemoryExplorerExtensionMessage,
  MemoryExplorerWebviewMessage,
  MemoryFilters,
} from './protocol';
import { MEMORY_EXPLORER_MESSAGE } from './protocol';
import { defaultFilters, sanitizeFilters, toMemoryExplorerViewModel } from './viewModelMapper';

const ASSETS = {
  template: 'memory-explorer.html',
  stylesheet: 'memory-explorer.css',
  script: 'memory-explorer.js',
} as const;

/** Read-only Agent Memory Explorer for Codex and Claude Code memories. */
export class MemoryExplorerWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private target: WorkspaceFolder | undefined;
  private result: MemoryDiscoveryResult | undefined;
  private filters: MemoryFilters = defaultFilters('codex');
  private selectedId: string | undefined;
  private requestSequence = 0;

  constructor(private readonly extensionUri: Uri) {}

  async show(provider: MemoryProvider, target: WorkspaceFolder): Promise<void> {
    this.target = target;
    this.filters = { ...this.filters, provider };
    if (this.panel != null) {
      this.panel.reveal(ViewColumn.Active);
      await this.refresh();
      return;
    }
    const panel = window.createWebviewPanel(
      'skillops.memoryExplorer',
      'SkillOps: Agent Memory Explorer',
      ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        enableFindWidget: true,
        localResourceRoots: [VscodeUri.joinPath(this.extensionUri, 'dist', 'webview')],
      },
    );
    this.panel = panel;
    panel.iconPath = {
      light: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops.png'),
      dark: VscodeUri.joinPath(this.extensionUri, 'media', 'skillops-dark.png'),
    };
    panel.webview.html = await renderWebviewHtml(panel, this.extensionUri, ASSETS);
    this.panelDisposables = [
      panel.webview.onDidReceiveMessage((message: MemoryExplorerWebviewMessage) =>
        this.handle(message),
      ),
      panel.onDidDispose(() => {
        this.disposePanel();
        this.panel = undefined;
      }),
    ];
  }

  dispose(): void {
    this.disposePanel();
    this.panel?.dispose();
    this.panel = undefined;
  }

  private handle(message: MemoryExplorerWebviewMessage): void {
    switch (message.type) {
      case MEMORY_EXPLORER_MESSAGE.ready:
      case MEMORY_EXPLORER_MESSAGE.refresh:
        void this.refresh();
        break;
      case MEMORY_EXPLORER_MESSAGE.filter:
        this.filters = sanitizeFilters(message.filters);
        this.selectedId = undefined;
        void this.publish(false);
        break;
      case MEMORY_EXPLORER_MESSAGE.select:
        this.selectedId = typeof message.id === 'string' ? message.id : undefined;
        void this.publish(false);
        break;
      case MEMORY_EXPLORER_MESSAGE.openSource:
        void this.openSource(message.id);
        break;
    }
  }

  private async refresh(): Promise<void> {
    if (this.panel == null) return;
    const requestId = ++this.requestSequence;
    await this.post({ type: MEMORY_EXPLORER_MESSAGE.loading });
    try {
      const settings = normalizeSettings(readInsightsSettings());
      const result = await discoverMemories(
        { codexHome: settings.codexHomePath, claudeHome: settings.claudeHomePath },
        this.target?.uri.fsPath,
      );
      if (requestId !== this.requestSequence) return;
      const previous = this.selectedId;
      this.result = result;
      await this.publish(previous !== undefined && !result.memories.some((m) => m.id === previous));
    } catch (error) {
      if (requestId !== this.requestSequence) return;
      await this.post({
        type: MEMORY_EXPLORER_MESSAGE.error,
        message: `Could not read agent memories: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  }

  private async publish(removedExternally: boolean): Promise<void> {
    if (this.result == null) return;
    const value = toMemoryExplorerViewModel({
      result: this.result,
      filters: this.filters,
      currentProject: this.target?.uri.fsPath,
      selectedId: this.selectedId,
      removedExternally,
      userHome: os.homedir(),
    });
    this.selectedId = value.selectedId;
    await this.post({ type: MEMORY_EXPLORER_MESSAGE.state, value });
  }

  /** Opens only a memory SkillOps discovered; the webview cannot name an arbitrary path. */
  private async openSource(id: string): Promise<void> {
    const memory = this.result?.memories.find((candidate) => candidate.id === id);
    if (memory == null) return;
    try {
      await window.showTextDocument(VscodeUri.file(memory.source), { preview: true });
    } catch (error) {
      void window.showErrorMessage(
        `Could not open the memory source: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  private async post(message: MemoryExplorerExtensionMessage): Promise<void> {
    await this.panel?.webview.postMessage(message);
  }

  private disposePanel(): void {
    this.requestSequence += 1;
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
