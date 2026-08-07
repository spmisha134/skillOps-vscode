import { html, LitElement, nothing, type TemplateResult } from 'lit';
import type { SkillConflictPolicy } from '../../../skills/copy/models';
import type { SkillPlatform } from '../../../skills/models/skill';
import type {
  ConflictAnswer,
  CopySkillsExtensionMessage,
  CopySkillsWebviewMessage,
  PlatformViewModel,
  SkillViewModel,
} from '../../copySkills/protocol';
import { COPY_SKILLS_MESSAGE } from '../../copySkills/protocol';

interface VsCodeApi {
  postMessage(message: CopySkillsWebviewMessage): void;
}

interface ConflictPrompt {
  readonly sourceName: string;
  readonly targetPath: string;
}

const CONFLICT_POLICIES: readonly {
  readonly policy: SkillConflictPolicy;
  readonly label: string;
  readonly detail: string;
}[] = [
  { policy: 'ask', label: 'Ask', detail: 'Decide for each conflicting skill.' },
  { policy: 'replace', label: 'Replace', detail: 'Replace the existing target skill directory.' },
  { policy: 'rename', label: 'Rename', detail: 'Create the target under the next free name.' },
  { policy: 'skip', label: 'Skip', detail: 'Leave the existing target unchanged.' },
];

export class CopySkillsApp extends LitElement {
  static override properties = {
    workspaceName: { state: true },
    platforms: { state: true },
    sourcePlatform: { state: true },
    targetPlatform: { state: true },
    skills: { state: true },
    selected: { state: true },
    query: { state: true },
    conflictPolicy: { state: true },
    emptyMessage: { state: true },
    busy: { state: true },
    busyMessage: { state: true },
    error: { state: true },
    conflict: { state: true },
  };

  declare private workspaceName: string;
  declare private platforms: readonly PlatformViewModel[];
  declare private sourcePlatform: SkillPlatform | undefined;
  declare private targetPlatform: SkillPlatform | undefined;
  declare private skills: readonly SkillViewModel[];
  declare private selected: ReadonlySet<string>;
  declare private query: string;
  declare private conflictPolicy: SkillConflictPolicy;
  declare private emptyMessage: string | undefined;
  declare private busy: boolean;
  declare private busyMessage: string;
  declare private error: string | undefined;
  declare private conflict: ConflictPrompt | undefined;
  private vscode: VsCodeApi | undefined;

  constructor() {
    super();
    this.workspaceName = '';
    this.platforms = [];
    this.skills = [];
    this.selected = new Set();
    this.query = '';
    this.conflictPolicy = 'ask';
    this.busy = false;
    this.busyMessage = '';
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
    vscode.postMessage({ type: COPY_SKILLS_MESSAGE.ready });
  }

  handleMessage(message: CopySkillsExtensionMessage): void {
    switch (message.type) {
      case COPY_SKILLS_MESSAGE.initialize: {
        this.workspaceName = message.workspaceName;
        this.platforms = message.platforms;
        const [first, second] = message.platforms;
        if (this.sourcePlatform == null && first != null) this.selectSource(first.id);
        if (this.targetPlatform == null && second != null) this.targetPlatform = second.id;
        break;
      }
      case COPY_SKILLS_MESSAGE.skills:
        if (message.platform !== this.sourcePlatform) break;
        this.skills = message.skills;
        this.emptyMessage = message.emptyMessage;
        this.selected = new Set();
        break;
      case COPY_SKILLS_MESSAGE.busy:
        this.busy = true;
        this.busyMessage = message.message;
        this.error = undefined;
        break;
      case COPY_SKILLS_MESSAGE.conflict:
        this.conflict = { sourceName: message.sourceName, targetPath: message.targetPath };
        break;
      case COPY_SKILLS_MESSAGE.result:
        this.busy = false;
        this.conflict = undefined;
        break;
      case COPY_SKILLS_MESSAGE.error:
        this.busy = false;
        this.conflict = undefined;
        this.error = message.message;
        break;
    }
  }

  protected override render(): TemplateResult {
    if (!this.platforms.length) {
      return html`<section class="loading" aria-busy="true">
        <span class="spinner"></span>Loading…
      </section>`;
    }
    return html`
      <main>
        <header>
          <p class="eyebrow">SkillOps · ${this.workspaceName}</p>
          <h1>Copy Skills</h1>
          <p>Copy and convert repository skills between Codex, Claude, and Gemini.</p>
        </header>
        ${this.error == null ? nothing : html`<div class="message message--error" role="alert">${this.error}</div>`}
        <section class="panels">${this.renderSource()} ${this.renderTarget()}</section>
        <footer class="actions">
          <span class="status">${this.busy ? this.busyMessage : this.selectionSummary()}</span>
          <button type="button" ?disabled=${this.busy || !this.canCopy()} @click=${this.submit}>
            ${this.busy ? html`<span class="spinner"></span>Copying…` : 'Copy Skills'}
          </button>
        </footer>
        ${this.renderConflict()}
      </main>
    `;
  }

  private renderSource(): TemplateResult {
    const visible = this.visibleSkills();
    return html`
      <section class="panel">
        <h2>Source</h2>
        <label>
          <span>Copy from</span>
          <select
            name="sourcePlatform"
            ?disabled=${this.busy}
            @change=${(event: Event) =>
              this.selectSource((event.target as HTMLSelectElement).value as SkillPlatform)}
          >
            ${this.platforms.map(
              (platform) => html`
                <option value=${platform.id} ?selected=${platform.id === this.sourcePlatform}>
                  ${platform.displayName} — ${platform.skillsDirectory}
                </option>
              `,
            )}
          </select>
        </label>
        <label>
          <span>Filter skills</span>
          <input
            name="query"
            type="search"
            placeholder="Search by name"
            .value=${this.query}
            ?disabled=${this.busy}
            @input=${(event: Event) => {
              this.query = (event.target as HTMLInputElement).value;
            }}
          />
        </label>
        <div class="list-header">
          <button type="button" class="link" ?disabled=${this.busy} @click=${this.selectAll}>
            Select all valid
          </button>
          <button type="button" class="link" ?disabled=${this.busy} @click=${this.clearSelection}>
            Clear
          </button>
        </div>
        ${
          visible.length
            ? html`<ul class="skills">
                ${visible.map((skill) => this.renderSkill(skill))}
              </ul>`
            : html`<p class="empty">${this.emptyMessage ?? 'No skills match the filter.'}</p>`
        }
      </section>
    `;
  }

  private renderSkill(skill: SkillViewModel): TemplateResult {
    return html`
      <li class=${skill.isValid ? 'skill' : 'skill skill--invalid'}>
        <label>
          <input
            type="checkbox"
            .checked=${this.selected.has(skill.folderName)}
            ?disabled=${this.busy || !skill.isValid}
            @change=${() => this.toggle(skill.folderName)}
          />
          <span class="skill__name">${skill.folderName}</span>
        </label>
        <p class="skill__detail">
          ${skill.isValid ? (skill.displayName ?? '') : `Invalid source — ${skill.issue ?? 'unknown issue'}`}
        </p>
      </li>
    `;
  }

  private renderTarget(): TemplateResult {
    const targets = this.platforms.filter((platform) => platform.id !== this.sourcePlatform);
    return html`
      <section class="panel">
        <h2>Target</h2>
        <label>
          <span>Copy to</span>
          <select
            name="targetPlatform"
            ?disabled=${this.busy}
            @change=${(event: Event) => {
              this.targetPlatform = (event.target as HTMLSelectElement).value as SkillPlatform;
            }}
          >
            ${targets.map(
              (platform) => html`
                <option value=${platform.id} ?selected=${platform.id === this.targetPlatform}>
                  ${platform.displayName} — ${platform.skillsDirectory}
                </option>
              `,
            )}
          </select>
        </label>
        <fieldset ?disabled=${this.busy}>
          <legend>When a target skill already exists</legend>
          ${CONFLICT_POLICIES.map(
            ({ policy, label, detail }) => html`
              <label class="check">
                <input
                  type="radio"
                  name="conflictPolicy"
                  value=${policy}
                  .checked=${this.conflictPolicy === policy}
                  @change=${() => {
                    this.conflictPolicy = policy;
                  }}
                />
                <span><strong>${label}</strong><small>${detail}</small></span>
              </label>
            `,
          )}
        </fieldset>
      </section>
    `;
  }

  private renderConflict(): TemplateResult | typeof nothing {
    const conflict = this.conflict;
    if (conflict == null) return nothing;
    return html`
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Resolve skill conflict">
        <section class="dialog__body">
          <h2>Target skill already exists</h2>
          <p class="dialog__target">${conflict.targetPath}</p>
          <div class="dialog__actions">
            <button type="button" @click=${() => this.answerConflict({ policy: 'replace' })}>
              Replace
            </button>
            <button
              type="button"
              class="secondary"
              @click=${() => this.answerConflict({ policy: 'skip' })}
            >
              Skip
            </button>
            <button
              type="button"
              class="secondary"
              @click=${() => this.answerConflict({ policy: 'cancel' })}
            >
              Cancel
            </button>
          </div>
        </section>
      </div>
    `;
  }

  private readonly onMessage = (event: MessageEvent<CopySkillsExtensionMessage>): void => {
    this.handleMessage(event.data);
  };

  private visibleSkills(): readonly SkillViewModel[] {
    const query = this.query.trim().toLowerCase();
    if (!query) return this.skills;
    return this.skills.filter((skill) =>
      [skill.folderName, skill.displayName ?? ''].some((value) =>
        value.toLowerCase().includes(query),
      ),
    );
  }

  private selectSource(platform: SkillPlatform): void {
    this.sourcePlatform = platform;
    this.skills = [];
    this.selected = new Set();
    this.emptyMessage = undefined;
    if (this.targetPlatform === platform) {
      this.targetPlatform = this.platforms.find((option) => option.id !== platform)?.id;
    }
    this.vscode?.postMessage({ type: COPY_SKILLS_MESSAGE.loadSkills, platform });
  }

  private toggle(folderName: string): void {
    const next = new Set(this.selected);
    if (!next.delete(folderName)) next.add(folderName);
    this.selected = next;
  }

  private readonly selectAll = (): void => {
    this.selected = new Set(
      this.visibleSkills()
        .filter((skill) => skill.isValid)
        .map((skill) => skill.folderName),
    );
  };

  private readonly clearSelection = (): void => {
    this.selected = new Set();
  };

  private canCopy(): boolean {
    return this.selected.size > 0 && this.sourcePlatform != null && this.targetPlatform != null;
  }

  private selectionSummary(): string {
    const valid = this.skills.filter((skill) => skill.isValid).length;
    return `${this.selected.size} of ${valid} valid skill(s) selected`;
  }

  private readonly submit = (): void => {
    const sourcePlatform = this.sourcePlatform;
    const targetPlatform = this.targetPlatform;
    if (sourcePlatform == null || targetPlatform == null) return;
    this.error = undefined;
    this.vscode?.postMessage({
      type: COPY_SKILLS_MESSAGE.submit,
      value: {
        sourcePlatform,
        targetPlatform,
        skillNames: [...this.selected],
        conflictPolicy: this.conflictPolicy,
      },
    });
  };

  private answerConflict(value: ConflictAnswer): void {
    this.conflict = undefined;
    this.vscode?.postMessage({ type: COPY_SKILLS_MESSAGE.resolveConflict, value });
  }
}
