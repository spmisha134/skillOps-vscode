import { html, LitElement, nothing, type TemplateResult } from 'lit';
import type { AgentKind } from '../../../agentConfig/models';
import type {
  AgentSettingsAction,
  AgentSettingsExtensionMessage,
  AgentSettingsViewModel,
  AgentSettingsWebviewMessage,
} from '../../agentSettings/protocol';
import { AGENT_SETTINGS_MESSAGE } from '../../agentSettings/protocol';

interface VsCodeApi {
  postMessage(message: AgentSettingsWebviewMessage): void;
}

export class AgentSettingsApp extends LitElement {
  static override properties = {
    model: { state: true },
    busy: { state: true },
    error: { state: true },
  };

  declare private model: AgentSettingsViewModel | undefined;
  declare private busy: boolean;
  declare private error: string | undefined;
  private vscode: VsCodeApi | undefined;

  constructor() {
    super();
    this.busy = true;
  }

  override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('message', this.onMessage);
  }

  override disconnectedCallback(): void {
    window.removeEventListener('message', this.onMessage);
    super.disconnectedCallback();
  }

  start(vscode: VsCodeApi): void {
    this.vscode = vscode;
    vscode.postMessage({ type: AGENT_SETTINGS_MESSAGE.ready });
  }

  handleMessage(message: AgentSettingsExtensionMessage): void {
    switch (message.type) {
      case AGENT_SETTINGS_MESSAGE.loading:
        this.busy = true;
        this.error = undefined;
        break;
      case AGENT_SETTINGS_MESSAGE.state:
        this.busy = false;
        this.model = message.value;
        break;
      case AGENT_SETTINGS_MESSAGE.error:
        this.busy = false;
        this.error = message.message;
        break;
    }
  }

  protected override render(): TemplateResult {
    const model = this.model;
    return html`
      <main>
        <header>
          <p class="eyebrow">SkillOps</p>
          <h1>Agent Settings &amp; Safety</h1>
          <p>
            Native agent configuration remains the source of truth. Protection labels describe
            agent-initiated actions only.
          </p>
        </header>
        ${
          this.error
            ? html`<div class="message message--error" role="alert">${this.error}</div>`
            : nothing
        }
        ${
          model == null
            ? html`<section class="loading" aria-busy="true">
                <span class="spinner"></span>Checking Codex, Claude Code, and Gemini CLI…
              </section>`
            : this.renderOverview(model)
        }
      </main>
    `;
  }

  private renderOverview(model: AgentSettingsViewModel): TemplateResult {
    const details = model.details;
    return html`
      <section class="overview">
        <table>
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">Status</th>
              <th scope="col">Version</th>
              <th scope="col">Configuration</th>
              <th scope="col">Protection</th>
            </tr>
          </thead>
          <tbody>
            ${model.rows.map(
              (row) => html`
                <tr
                  class=${row.agent === model.selected ? 'selected' : ''}
                  tabindex="0"
                  aria-selected=${row.agent === model.selected ? 'true' : 'false'}
                  @click=${() => this.select(row.agent)}
                  @keydown=${(event: KeyboardEvent) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      this.select(row.agent);
                    }
                  }}
                >
                  <td class="name">${row.name}</td>
                  <td>${row.status}</td>
                  <td>${row.version}</td>
                  <td>${row.configuration}</td>
                  <td>${row.protection}</td>
                </tr>
              `,
            )}
          </tbody>
        </table>
      </section>
      ${
        details
          ? html`<section class="details" aria-live="polite">
              <h2>${details.heading}</h2>
              <p><strong>Configuration:</strong> ${details.configuration}</p>
              <p><strong>Restrictions:</strong> ${details.restrictions}</p>
              <p class="hint">
                Native sources (higher/narrower settings may override broader defaults):
              </p>
              <ul class="sources">
                ${details.sources.map(
                  (source) =>
                    html`<li>
                      <span class="scope">${source.scope}</span>
                      <code>${source.path}</code>
                      <span class="summary">${source.summary}</span>
                    </li>`,
                )}
              </ul>
              ${details.warnings.map(
                (warning) => html`<p class="message message--warning">Warning: ${warning}</p>`,
              )}
              <p class="hint">
                Changes affect new agent sessions; SkillOps does not alter running sessions.
              </p>
            </section>`
          : nothing
      }
      <footer>
        <div class="actions">
          ${this.actionButton('reducePrompts', 'Reduce Approval Prompts Safely')}
          ${this.actionButton('safetyRules', 'Safety Rules…', model.selected == null)}
          ${this.actionButton('defaultModel', 'Change Default Model', false, true)}
          ${this.actionButton('revert', 'Revert Last SkillOps Change', false, true)}
        </div>
        <div class="actions">
          <button type="button" class="secondary" ?disabled=${this.busy} @click=${this.refresh}>
            ${this.busy ? html`<span class="spinner"></span>Refreshing…` : 'Refresh'}
          </button>
          <button
            type="button"
            class="secondary"
            ?disabled=${!details?.canOpenSource}
            @click=${() => this.vscode?.postMessage({ type: AGENT_SETTINGS_MESSAGE.openSource })}
          >
            Open Source
          </button>
        </div>
      </footer>
    `;
  }

  private actionButton(
    action: AgentSettingsAction,
    label: string,
    disabled = false,
    secondary = false,
  ): TemplateResult {
    return html`<button
      type="button"
      class=${secondary ? 'secondary' : ''}
      ?disabled=${disabled}
      @click=${() => this.vscode?.postMessage({ type: AGENT_SETTINGS_MESSAGE.action, action })}
    >
      ${label}
    </button>`;
  }

  private select(agent: AgentKind): void {
    this.vscode?.postMessage({ type: AGENT_SETTINGS_MESSAGE.select, agent });
  }

  private readonly onMessage = (event: MessageEvent<AgentSettingsExtensionMessage>): void => {
    this.handleMessage(event.data);
  };

  private readonly refresh = (): void => {
    this.vscode?.postMessage({ type: AGENT_SETTINGS_MESSAGE.refresh });
  };
}
