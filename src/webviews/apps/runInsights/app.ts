import { html, LitElement, nothing, type TemplateResult } from 'lit';
import type {
  ExtensionToWebviewMessage,
  RunInsightsViewModel,
  RunViewModel,
  WebviewToExtensionMessage,
} from '../../runInsights/protocol';
import { RUN_INSIGHTS_MESSAGE } from '../../runInsights/protocol';
import type { RunDetailActions } from './components/runDetails';
import { renderRunDetails } from './components/runDetails';

export interface VsCodeApi {
  postMessage(message: WebviewToExtensionMessage): void;
}

export type InsightsState =
  | { readonly status: 'loading'; readonly platformName: string }
  | { readonly status: 'ready'; readonly data: RunInsightsViewModel }
  | { readonly status: 'empty'; readonly platformName: string }
  | { readonly status: 'error'; readonly platformName: string; readonly message: string };

export class RunInsightsApp extends LitElement {
  static override properties = {
    state: { state: true },
    selectedSkill: { state: true },
    selectedRunId: { state: true },
  };

  declare private state: InsightsState;
  declare private selectedSkill: string | undefined;
  declare private selectedRunId: string | undefined;
  private vscode: VsCodeApi | undefined;
  private latestRequestId = 0;

  constructor() {
    super();
    this.state = { status: 'loading', platformName: 'Codex' };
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
    this.syncPageState();
    this.vscode.postMessage({ type: RUN_INSIGHTS_MESSAGE.ready });
  }

  handleMessage(message: ExtensionToWebviewMessage): void {
    if (message.requestId < this.latestRequestId) return;
    if (
      message.requestId === this.latestRequestId &&
      message.type === RUN_INSIGHTS_MESSAGE.loading &&
      this.state.status !== 'loading'
    ) {
      return;
    }
    this.latestRequestId = message.requestId;

    switch (message.type) {
      case RUN_INSIGHTS_MESSAGE.loading:
        this.state = { status: 'loading', platformName: message.platformName };
        break;
      case RUN_INSIGHTS_MESSAGE.report:
        this.setReport(message.value);
        break;
      case RUN_INSIGHTS_MESSAGE.error:
        this.state = {
          status: 'error',
          platformName: message.platformName,
          message: message.message,
        };
        break;
    }
    this.syncPageState();
  }

  protected override render(): TemplateResult {
    switch (this.state.status) {
      case 'loading':
        return this.renderLoading(this.state.platformName);
      case 'empty':
        return this.renderEmpty(this.state.platformName);
      case 'error':
        return html`
          <section class="state-card state-card--error" role="alert">
            <p class="section-label">Unable to load</p>
            <h2>Run Insights is unavailable</h2>
            <p>${this.state.message}</p>
            <button class="button button--secondary" type="button" @click=${this.requestRefresh}>
              Try again
            </button>
          </section>
        `;
      case 'ready':
        return this.renderReport(this.state.data);
    }
  }

  private readonly onMessage = (event: MessageEvent<ExtensionToWebviewMessage>): void => {
    this.handleMessage(event.data);
  };

  private setReport(report: RunInsightsViewModel): void {
    if (report.emptyMessage != null || report.runs.length === 0) {
      this.selectedSkill = undefined;
      this.selectedRunId = undefined;
      this.state = { status: 'empty', platformName: report.platformName };
      return;
    }

    const skills = this.skills(report);
    const selectedSkill =
      this.selectedSkill != null && skills.includes(this.selectedSkill)
        ? this.selectedSkill
        : skills[0];
    const runs = this.runsForSkill(report, selectedSkill);

    this.selectedSkill = selectedSkill;
    const requestedRun = report.runs.find((run) => run.id === report.selectedRunId);
    if (requestedRun != null) {
      this.selectedSkill = requestedRun.skillNames[0];
      this.selectedRunId = requestedRun.id;
    } else {
      this.selectedRunId = runs.some((run) => run.id === this.selectedRunId)
        ? this.selectedRunId
        : runs[0]?.id;
    }
    this.state = { status: 'ready', data: report };
  }

  private renderReport(report: RunInsightsViewModel): TemplateResult {
    const skills = this.skills(report);
    const runs = this.runsForSkill(report, this.selectedSkill);
    const selectedRun = runs.find((run) => run.id === this.selectedRunId);
    const skillCount = skills.filter((skill) => skill !== 'No skill').length;

    return html`
      ${this.renderWarnings(report.warnings)}
      <section class="overview" aria-label="Run overview">
        <div class="overview__copy">
          <p class="section-label">Local workspace activity</p>
          <h2>${report.platformName} usage at a glance</h2>
          <p>Review recent runs, token usage, and efficiency signals without leaving VS Code.</p>
        </div>
        <dl class="overview__stats">
          <div>
            <dd>${report.runs.length}</dd>
            <dt>Recent runs</dt>
          </div>
          <div>
            <dd>${skillCount}</dd>
            <dt>Skills used</dt>
          </div>
          <div>
            <dd>${report.warnings.length}</dd>
            <dt>Scan warnings</dt>
          </div>
        </dl>
      </section>
      <section class="run-picker" aria-label="Run selection">
        <div class="run-picker__heading">
          <div>
            <p class="section-label">Explore sessions</p>
            <h2>Choose a run</h2>
          </div>
          <span class="run-picker__result"
            >${runs.length} ${runs.length === 1 ? 'run' : 'runs'}</span
          >
        </div>
        <div class="run-picker__controls">
          <label>
            <span>Skill</span>
            <select @change=${this.onSkillChanged}>
              ${skills.map(
                (skill) =>
                  html`<option value=${skill} ?selected=${skill === this.selectedSkill}>
                    ${skill}
                  </option>`,
              )}
            </select>
          </label>
          <label>
            <span>Session</span>
            <select @change=${this.onRunChanged}>
              ${runs.map(
                (run) =>
                  html`<option value=${run.id} ?selected=${run.id === this.selectedRunId}>
                    ${
                      run.shortSessionId == null
                        ? run.updated
                        : `${run.updated} · ${run.shortSessionId}`
                    }
                  </option>`,
              )}
            </select>
          </label>
        </div>
      </section>
      ${selectedRun == null ? nothing : renderRunDetails(selectedRun, this.runActions)}
    `;
  }

  private renderEmpty(platformName: string): TemplateResult {
    return html`
      <section class="state-card state-card--empty">
        <div class="state-card__illustration" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <p class="section-label">Nothing to display yet</p>
        <h2>No ${platformName} runs found</h2>
        <p>No ${platformName} sessions matched this workspace.</p>
        <button class="button button--secondary" type="button" @click=${this.requestRefresh}>
          Refresh sessions
        </button>
      </section>
    `;
  }

  private renderLoading(platformName: string): TemplateResult {
    return html`
      <section class="loading-state" aria-busy="true" aria-label="Loading ${platformName} sessions">
        <div class="loading-state__label">
          <span class="spinner"></span>Loading ${platformName} run insights…
        </div>
        <div class="skeleton skeleton--hero"></div>
        <div class="skeleton-grid">
          <div class="skeleton skeleton--control"></div>
          <div class="skeleton skeleton--control"></div>
        </div>
        <div class="skeleton-grid skeleton-grid--metrics">
          ${Array.from({ length: 4 }, () => html`<div class="skeleton skeleton--metric"></div>`)}
        </div>
        <span class="sr-only">Loading ${platformName} run insights…</span>
      </section>
    `;
  }

  private renderWarnings(warnings: readonly string[]): TemplateResult {
    if (warnings.length === 0) return html``;
    return html`
      <section class="scan-warnings" aria-labelledby="scan-warnings-heading">
        <div class="scan-warnings__header">
          <div>
            <p class="section-label">Session scan</p>
            <h2 id="scan-warnings-heading">Some session data was partially readable</h2>
          </div>
          <span class="count-badge">${warnings.length}</span>
        </div>
        <ul>
          ${warnings.map((warning) => html`<li>${warning}</li>`)}
        </ul>
      </section>
    `;
  }

  private skills(report: RunInsightsViewModel): readonly string[] {
    return [...new Set(report.runs.flatMap((run) => run.skillNames))];
  }

  private runsForSkill(
    report: RunInsightsViewModel,
    skill: string | undefined,
  ): RunInsightsViewModel['runs'] {
    return skill == null ? [] : report.runs.filter((run) => run.skillNames.includes(skill));
  }

  private readonly runActions: RunDetailActions = {
    resume: (run: RunViewModel) => {
      this.vscode?.postMessage({ type: RUN_INSIGHTS_MESSAGE.resume, runId: run.id });
    },
    copySessionId: (sessionId: string) => {
      this.vscode?.postMessage({ type: RUN_INSIGHTS_MESSAGE.copySessionId, sessionId });
    },
  };

  private readonly onSkillChanged = (event: Event): void => {
    const report = this.state.status === 'ready' ? this.state.data : undefined;
    if (report == null) return;

    this.selectedSkill = (event.currentTarget as HTMLSelectElement).value;
    this.selectedRunId = this.runsForSkill(report, this.selectedSkill)[0]?.id;
  };

  private readonly onRunChanged = (event: Event): void => {
    this.selectedRunId = (event.currentTarget as HTMLSelectElement).value;
  };

  requestRefresh(): void {
    if (this.state.status === 'loading') return;
    this.state = { status: 'loading', platformName: this.platformName() };
    this.syncPageState();
    this.vscode?.postMessage({ type: RUN_INSIGHTS_MESSAGE.refresh });
  }

  private syncPageState(): void {
    const loading = this.state.status === 'loading';
    this.toggleAttribute('aria-busy', loading);
    const refreshButton = document.getElementById('refresh');
    if (refreshButton instanceof HTMLButtonElement) refreshButton.disabled = loading;
    const pageTitle = document.getElementById('page-title');
    if (pageTitle != null) pageTitle.textContent = `${this.platformName()} Run Insights`;
  }

  private platformName(): string {
    return this.state.status === 'ready' ? this.state.data.platformName : this.state.platformName;
  }
}
