import os from 'node:os';
import type { Disposable, Uri, WebviewPanel, WorkspaceFolder } from 'vscode';
import { Uri as VscodeUri, ViewColumn, window } from 'vscode';
import { discoverAgentConfiguration } from '../../agentConfig/agentDiscovery';
import {
  runDefaultModelWorkflow,
  runPromptReductionWorkflow,
  runRevertWorkflow,
  runSafetyRuleWorkflow,
} from '../../agentConfig/agentConfigWorkflows';
import { agentHomes } from '../../agentConfig/agentHomes';
import type { AgentKind, AgentOverview } from '../../agentConfig/models';
import type { SafeConfigurationWriter } from '../../agentConfig/safeConfigurationWriter';
import { readInsightsSettings } from '../../insights/settings/vscodeInsightsSettings';
import { renderWebviewHtml } from '../webviewHtml';
import type {
  AgentSettingsAction,
  AgentSettingsExtensionMessage,
  AgentSettingsWebviewMessage,
} from './protocol';
import { AGENT_SETTINGS_MESSAGE } from './protocol';
import { firstReadableSource, isAgentKind, toAgentSettingsViewModel } from './viewModelMapper';

const ASSETS = {
  template: 'agent-settings.html',
  stylesheet: 'agent-settings.css',
  script: 'agent-settings.js',
} as const;

const ACTIONS: readonly AgentSettingsAction[] = [
  'reducePrompts',
  'safetyRules',
  'defaultModel',
  'revert',
];

/** Agent Settings & Safety: inspect native configuration and make reviewed, revertible changes. */
export class AgentSettingsWebviewProvider implements Disposable {
  private panel: WebviewPanel | undefined;
  private panelDisposables: Disposable[] = [];
  private target: WorkspaceFolder | undefined;
  private overviews: readonly AgentOverview[] = [];
  private selected: AgentKind | undefined;
  private requestSequence = 0;
  private busy = false;

  constructor(
    private readonly extensionUri: Uri,
    private readonly writer: SafeConfigurationWriter,
  ) {}

  async show(target: WorkspaceFolder): Promise<void> {
    this.target = target;
    if (this.panel != null) {
      this.panel.reveal(ViewColumn.Active);
      await this.refresh();
      return;
    }
    const panel = window.createWebviewPanel(
      'skillops.agentSettings',
      'SkillOps: Agent Settings & Safety',
      ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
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
      panel.webview.onDidReceiveMessage((message: AgentSettingsWebviewMessage) =>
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

  private handle(message: AgentSettingsWebviewMessage): void {
    switch (message.type) {
      case AGENT_SETTINGS_MESSAGE.ready:
      case AGENT_SETTINGS_MESSAGE.refresh:
        void this.refresh();
        break;
      case AGENT_SETTINGS_MESSAGE.select:
        if (isAgentKind(message.agent)) {
          this.selected = message.agent;
          void this.publish();
        }
        break;
      case AGENT_SETTINGS_MESSAGE.openSource:
        void this.openSource();
        break;
      case AGENT_SETTINGS_MESSAGE.action:
        if (ACTIONS.includes(message.action)) void this.run(message.action);
        break;
    }
  }

  private async run(action: AgentSettingsAction): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const homes = agentHomes(readInsightsSettings());
      const projectRoot = this.target?.uri.fsPath;
      const changed =
        action === 'reducePrompts'
          ? await runPromptReductionWorkflow(projectRoot, homes, this.writer)
          : action === 'safetyRules'
            ? this.selected !== undefined &&
              (await runSafetyRuleWorkflow(this.selected, projectRoot, homes, this.writer))
            : action === 'defaultModel'
              ? await runDefaultModelWorkflow(projectRoot, homes, this.writer)
              : await runRevertWorkflow(this.writer);
      if (changed) await this.refresh();
    } finally {
      this.busy = false;
    }
  }

  private async refresh(): Promise<void> {
    if (this.panel == null) return;
    const requestId = ++this.requestSequence;
    await this.post({ type: AGENT_SETTINGS_MESSAGE.loading });
    try {
      const overviews = await discoverAgentConfiguration(
        agentHomes(readInsightsSettings()),
        this.target?.uri.fsPath,
      );
      if (requestId !== this.requestSequence) return;
      this.overviews = overviews;
      await this.publish();
    } catch (error) {
      if (requestId !== this.requestSequence) return;
      await this.post({
        type: AGENT_SETTINGS_MESSAGE.error,
        message: `Could not inspect agent configuration: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  }

  private async publish(): Promise<void> {
    const value = toAgentSettingsViewModel(this.overviews, this.selected, os.homedir());
    this.selected = value.selected;
    await this.post({ type: AGENT_SETTINGS_MESSAGE.state, value });
  }

  /** Opens only a configuration file SkillOps discovered for the selected agent. */
  private async openSource(): Promise<void> {
    const source = firstReadableSource(
      this.overviews.find((overview) => overview.agent === this.selected),
    );
    if (!source) return;
    try {
      await window.showTextDocument(VscodeUri.file(source.path), { preview: true });
    } catch (error) {
      void window.showErrorMessage(
        `Could not open the configuration source: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  private async post(message: AgentSettingsExtensionMessage): Promise<void> {
    await this.panel?.webview.postMessage(message);
  }

  private disposePanel(): void {
    this.requestSequence += 1;
    this.panelDisposables.forEach((disposable) => disposable.dispose());
    this.panelDisposables = [];
  }
}
