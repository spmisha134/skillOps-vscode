import { html, LitElement, nothing, type TemplateResult } from 'lit';
import type {
  QuickActionViewModel,
  ResumeSessionExtensionMessage,
  ResumeSessionViewModel,
  ResumeSessionWebviewMessage,
  SessionChoices,
  SessionViewModel,
} from '../../resumeSession/protocol';
import { RESUME_SESSION_MESSAGE } from '../../resumeSession/protocol';

interface VsCodeApi {
  postMessage(message: ResumeSessionWebviewMessage): void;
}

const matches = (session: SessionViewModel, query: string): boolean =>
  [
    session.task,
    session.sessionId,
    session.workingDirectory,
    session.skills.join(' '),
    session.relation?.sessionId ?? '',
  ].some((value) => value.toLowerCase().includes(query));

export class ResumeSessionApp extends LitElement {
  static override properties = {
    model: { state: true },
    platformName: { state: true },
    query: { state: true },
    namedSession: { state: true },
    busy: { state: true },
    error: { state: true },
    operation: { state: true },
    warningsVisible: { state: true },
  };

  /** Scan notices are informational, so they fade on their own. */
  static readonly warningTimeoutMs = 8_000;

  declare private model: ResumeSessionViewModel | undefined;
  declare private platformName: string;
  declare private query: string;
  declare private namedSession: string;
  declare private busy: boolean;
  declare private error: string | undefined;
  declare private operation: 'resume' | 'fork';
  declare private warningsVisible: boolean;
  private warningTimer: ReturnType<typeof setTimeout> | undefined;
  private choiceTimer: ReturnType<typeof setTimeout> | undefined;
  private vscode: VsCodeApi | undefined;

  constructor() {
    super();
    this.platformName = '';
    this.query = '';
    this.namedSession = '';
    this.busy = false;
    this.operation = 'resume';
    this.warningsVisible = false;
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
    clearTimeout(this.warningTimer);
    super.disconnectedCallback();
  }

  start(vscode: VsCodeApi): void {
    this.vscode = vscode;
    vscode.postMessage({ type: RESUME_SESSION_MESSAGE.ready });
  }

  handleMessage(message: ResumeSessionExtensionMessage): void {
    switch (message.type) {
      case RESUME_SESSION_MESSAGE.loading:
        this.platformName = message.platformName;
        this.operation = message.operation;
        this.busy = true;
        this.error = undefined;
        break;
      case RESUME_SESSION_MESSAGE.sessions: {
        // Only a fresh scan (after loading) shows notices; choice updates keep them hidden.
        const freshScan = this.busy || this.model == null;
        this.busy = false;
        this.error = undefined;
        this.model = message.value;
        this.platformName = message.value.platformName;
        this.operation = message.value.operation;
        if (freshScan) this.showWarnings(message.value.warnings.length > 0);
        break;
      }
      case RESUME_SESSION_MESSAGE.error:
        this.busy = false;
        this.error = message.message;
        break;
    }
  }

  protected override render(): TemplateResult {
    const model = this.model;
    if (model == null) {
      return html`<main>
        ${
          this.error == null
            ? html`<section class="loading" aria-busy="true">
                <span class="spinner"></span>Scanning local ${this.platformName}
                sessions${this.operation === 'fork' ? ' from every project' : ''}…
              </section>`
            : html`<div class="message message--error" role="alert">${this.error}</div>`
        }
      </main>`;
    }

    const sessions = this.visibleSessions(model);
    return html`
      <main>
        <header>
          <p class="eyebrow">SkillOps · ${model.workspaceName}</p>
          <h1>${this.verb()} ${model.platformName} Session</h1>
          <p>
            ${
              model.operation === 'fork'
                ? html`Pick a session from any project and fork it into
                    <code>${model.targetProject}</code>. The original session is left unchanged.`
                : 'Pick a local session and continue it in a new terminal.'
            }
          </p>
        </header>
        ${this.error == null ? nothing : html`<div class="message message--error" role="alert">${this.error}</div>`}
        ${
          this.warningsVisible && model.warnings.length
            ? html`<div class="message message--warning message--dismissible" role="status">
                <ul>
                  ${model.warnings.map((warning) => html`<li>${warning}</li>`)}
                </ul>
                <button
                  type="button"
                  class="dismiss"
                  aria-label="Dismiss"
                  title="Dismiss"
                  @click=${() => this.showWarnings(false)}
                >
                  ×
                </button>
              </div>`
            : nothing
        }
        ${this.renderChoices(model)} ${this.renderQuickActions(model.quickActions)}
        <section class="toolbar">
          <input
            name="query"
            type="search"
            placeholder="Search task, skill, session ID, or directory"
            .value=${this.query}
            @input=${(event: Event) => {
              this.query = (event.target as HTMLInputElement).value;
            }}
          />
          <button type="button" class="secondary" ?disabled=${this.busy} @click=${this.refresh}>
            ${this.busy ? html`<span class="spinner"></span>Refreshing…` : 'Refresh'}
          </button>
        </section>
        ${
          sessions.length
            ? html`<ul class="sessions">
                ${sessions.map((session) => this.renderSession(session))}
              </ul>`
            : html`<p class="empty">
                ${model.emptyMessage ?? 'No sessions match the current search.'}
              </p>`
        }
      </main>
    `;
  }

  private renderChoices(model: ResumeSessionViewModel): TemplateResult {
    const selected = model.permissionOptions.find(
      (option) => option.mode === model.choices.permissionMode,
    );
    return html`
      <section class="choices">
        <label class="choice">
          <span class="choice__label">Model</span>
          <input
            name="model"
            type="text"
            list="model-suggestions"
            placeholder="No model override"
            .value=${model.choices.modelName}
            @input=${(event: Event) =>
              this.sendChoices(
                { ...model.choices, modelName: (event.target as HTMLInputElement).value },
                true,
              )}
          />
          <datalist id="model-suggestions">
            ${model.modelSuggestions.map((name) => html`<option value=${name}></option>`)}
          </datalist>
        </label>
        <label class="choice">
          <span class="choice__label">Access</span>
          <select
            name="permissionMode"
            @change=${(event: Event) =>
              this.sendChoices({
                ...model.choices,
                permissionMode: (event.target as HTMLSelectElement).value,
              })}
          >
            ${model.permissionOptions.map(
              (option) =>
                html`<option
                  value=${option.mode}
                  ?selected=${option.mode === model.choices.permissionMode}
                >
                  ${option.label}
                </option>`,
            )}
          </select>
          <span class="choice__detail">${selected?.description ?? ''}</span>
        </label>
      </section>
    `;
  }

  private sendChoices(choices: SessionChoices, debounce = false): void {
    clearTimeout(this.choiceTimer);
    const send = (): void =>
      this.vscode?.postMessage({ type: RESUME_SESSION_MESSAGE.choices, choices });
    if (debounce) this.choiceTimer = setTimeout(send, 250);
    else send();
  }

  private verb(): string {
    return this.operation === 'fork' ? 'Fork' : 'Resume';
  }

  private renderQuickActions(
    actions: readonly QuickActionViewModel[],
  ): TemplateResult | typeof nothing {
    if (!actions.length) return nothing;
    return html`
      <section class="quick-actions">
        <h2>Shortcuts</h2>
        <div class="quick-actions__grid">
          ${actions.map((action) =>
            action.requiresName
              ? html`
                  <div class="quick-action">
                    <p class="quick-action__label">${action.label}</p>
                    <p class="quick-action__detail">${action.description}</p>
                    <div class="quick-action__named">
                      <input
                        name="sessionName"
                        type="text"
                        placeholder="Session name"
                        .value=${this.namedSession}
                        @input=${(event: Event) => {
                          this.namedSession = (event.target as HTMLInputElement).value;
                        }}
                      />
                      <button
                        type="button"
                        ?disabled=${!this.namedSession.trim()}
                        @click=${() =>
                          this.vscode?.postMessage({
                            type: RESUME_SESSION_MESSAGE.quickAction,
                            action: action.id,
                            name: this.namedSession,
                          })}
                      >
                        Resume
                      </button>
                    </div>
                  </div>
                `
              : html`
                  <button
                    type="button"
                    class="quick-action quick-action--button"
                    @click=${() =>
                      this.vscode?.postMessage({
                        type: RESUME_SESSION_MESSAGE.quickAction,
                        action: action.id,
                      })}
                  >
                    <span class="quick-action__label">${action.label}</span>
                    <span class="quick-action__detail">${action.description}</span>
                    <code>${action.command}</code>
                  </button>
                `,
          )}
        </div>
      </section>
    `;
  }

  private renderSession(session: SessionViewModel): TemplateResult {
    return html`
      <li class="session">
        <div class="session__body">
          <p class="session__task">
            ${
              session.relation
                ? html`<span class="badge" title=${session.relation.sessionId}
                    >${session.relation.label}</span
                  >`
                : nothing
            }${session.task}
          </p>
          <p class="session__meta">
            ${[
              session.shortId,
              this.operation === 'fork' ? session.projectName : undefined,
              session.modelName,
              session.updated,
              session.skills.join(', ') || 'No skill',
              session.tokens,
            ]
              .filter((part): part is string => part != null)
              .join(' · ')}
          </p>
          <p class="session__directory">${session.workingDirectory}</p>
          <code>${session.command}</code>
        </div>
        <div class="session__actions">
          <button
            type="button"
            @click=${() =>
              this.vscode?.postMessage({
                type: RESUME_SESSION_MESSAGE.launch,
                sessionId: session.sessionId,
              })}
          >
            ${this.verb()}
          </button>
          <button
            type="button"
            class="secondary"
            @click=${() =>
              this.vscode?.postMessage({
                type: RESUME_SESSION_MESSAGE.copySessionId,
                sessionId: session.sessionId,
              })}
          >
            Copy ID
          </button>
        </div>
      </li>
    `;
  }

  private readonly onMessage = (event: MessageEvent<ResumeSessionExtensionMessage>): void => {
    this.handleMessage(event.data);
  };

  private visibleSessions(model: ResumeSessionViewModel): readonly SessionViewModel[] {
    const query = this.query.trim().toLowerCase();
    if (!query) return model.sessions;
    return model.sessions.filter((session) => matches(session, query));
  }

  private readonly refresh = (): void => {
    this.vscode?.postMessage({ type: RESUME_SESSION_MESSAGE.refresh });
  };

  private showWarnings(visible: boolean): void {
    clearTimeout(this.warningTimer);
    this.warningsVisible = visible;
    if (visible) {
      this.warningTimer = setTimeout(() => {
        this.warningsVisible = false;
      }, ResumeSessionApp.warningTimeoutMs);
    }
  }
}
