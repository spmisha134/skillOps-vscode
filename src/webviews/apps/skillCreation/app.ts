import { html, LitElement, nothing, type TemplateResult } from 'lit';
import { normalizeSkillName } from '../../../skills/generation/nameNormalizer';
import type { SkillDefinition, SkillPlatform } from '../../../skills/models/skill';
import type {
  SkillCreationExtensionMessage,
  SkillCreationWebviewMessage,
} from '../../skillCreation/protocol';
import { SKILL_CREATION_MESSAGE } from '../../skillCreation/protocol';

interface VsCodeApi {
  postMessage(message: SkillCreationWebviewMessage): void;
}

const SUCCESS_MESSAGE_DURATION_MS = 5_000;

export class SkillCreationApp extends LitElement {
  static override properties = {
    platform: { state: true },
    platformName: { state: true },
    workspaceName: { state: true },
    busy: { state: true },
    error: { state: true },
    created: { state: true },
  };

  declare private platform: SkillPlatform | undefined;
  declare private platformName: string;
  declare private workspaceName: string;
  declare private busy: boolean;
  declare private error: string | undefined;
  declare private created: string | undefined;
  private vscode: VsCodeApi | undefined;
  private successMessageTimer: number | undefined;

  constructor() {
    super();
    this.platformName = '';
    this.workspaceName = '';
    this.busy = false;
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
    this.clearSuccessMessage();
    super.disconnectedCallback();
  }

  start(vscode: VsCodeApi): void {
    this.vscode = vscode;
    vscode.postMessage({ type: SKILL_CREATION_MESSAGE.ready });
  }

  handleMessage(message: SkillCreationExtensionMessage): void {
    switch (message.type) {
      case SKILL_CREATION_MESSAGE.initialize:
        this.clearSuccessMessage();
        this.platform = message.platform;
        this.platformName = message.platformName;
        this.workspaceName = message.workspaceName;
        this.busy = false;
        this.error = undefined;
        break;
      case SKILL_CREATION_MESSAGE.submitting:
        this.clearSuccessMessage();
        this.busy = true;
        this.error = undefined;
        break;
      case SKILL_CREATION_MESSAGE.error:
        this.clearSuccessMessage();
        this.busy = false;
        this.error = message.message;
        break;
      case SKILL_CREATION_MESSAGE.created:
        this.clearSuccessMessage();
        this.busy = false;
        this.created = message.message;
        this.successMessageTimer = window.setTimeout(() => {
          this.created = undefined;
          this.successMessageTimer = undefined;
        }, SUCCESS_MESSAGE_DURATION_MS);
        break;
    }
  }

  protected override render(): TemplateResult {
    if (this.platform == null) {
      return html`<section class="loading" aria-busy="true">
        <span class="spinner"></span>Loading…
      </section>`;
    }
    return html`
      <main>
        <header>
          <p class="eyebrow">SkillOps · ${this.workspaceName}</p>
          <h1>Create ${this.platformName} Skill</h1>
          <p>Create a repository-scoped skill using the same content and defaults on every IDE.</p>
        </header>
        ${
          this.error == null
            ? nothing
            : html`<div class="message message--error" role="alert">${this.error}</div>`
        }
        ${
          this.created == null
            ? nothing
            : html`<div class="message message--success" role="status">${this.created}</div>`
        }
        <form @submit=${this.submit}>
          <label>
            <span>Skill name</span>
            <input
              name="name"
              type="text"
              required
              autofocus
              ?disabled=${this.busy}
              placeholder="my-skill"
              aria-describedby="name-help"
            />
            <small id="name-help">Names are normalized to lowercase kebab-case.</small>
          </label>
          <label>
            <span>Description</span>
            <textarea
              name="description"
              required
              rows="5"
              ?disabled=${this.busy}
              placeholder="Explain when and how this skill should be used."
            ></textarea>
          </label>
          <fieldset ?disabled=${this.busy}>
            <legend>Optional folders</legend>
            <label class="check">
              <input name="scripts" type="checkbox" checked />
              <span>Create scripts folder</span>
            </label>
            <label class="check">
              <input name="assets" type="checkbox" checked />
              <span>Create assets folder</span>
            </label>
          </fieldset>
          <button type="submit" ?disabled=${this.busy}>
            ${this.busy ? html`<span class="spinner"></span>Creating…` : `Create ${this.platformName} Skill`}
          </button>
        </form>
      </main>
    `;
  }

  private readonly onMessage = (event: MessageEvent<SkillCreationExtensionMessage>): void => {
    this.handleMessage(event.data);
  };

  private clearSuccessMessage(): void {
    if (this.successMessageTimer != null) {
      window.clearTimeout(this.successMessageTimer);
      this.successMessageTimer = undefined;
    }
    this.created = undefined;
  }

  private readonly submit = (event: SubmitEvent): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const name = String(form.get('name') ?? '').trim();
    const description = String(form.get('description') ?? '').trim();
    try {
      normalizeSkillName(name);
      if (!description) throw new Error('Description is required.');
      const value: SkillDefinition = {
        name,
        description,
        createScriptsDirectory: form.has('scripts'),
        createAssetsDirectory: form.has('assets'),
      };
      this.error = undefined;
      this.vscode?.postMessage({ type: SKILL_CREATION_MESSAGE.submit, value });
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    }
  };
}
