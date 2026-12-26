import { html, LitElement, nothing, type TemplateResult } from 'lit';
import type {
  MemoryExplorerExtensionMessage,
  MemoryExplorerViewModel,
  MemoryExplorerWebviewMessage,
  MemoryFilters,
} from '../../memoryExplorer/protocol';
import { MEMORY_EXPLORER_MESSAGE } from '../../memoryExplorer/protocol';

interface VsCodeApi {
  postMessage(message: MemoryExplorerWebviewMessage): void;
}

const OPTIONS = {
  provider: [
    ['all', 'All agents'],
    ['codex', 'Codex'],
    ['claude', 'Claude Code'],
  ],
  project: [
    ['all', 'All projects'],
    ['current', 'Current project'],
    ['other', 'Other projects'],
    ['unknown', 'Unknown project'],
  ],
  scope: [
    ['all', 'All scopes'],
    ['project', 'Project'],
    ['global', 'Global'],
    ['unknown', 'Unknown'],
  ],
} as const;

export class MemoryExplorerApp extends LitElement {
  static override properties = {
    model: { state: true },
    busy: { state: true },
    error: { state: true },
  };

  declare private model: MemoryExplorerViewModel | undefined;
  declare private busy: boolean;
  declare private error: string | undefined;
  private vscode: VsCodeApi | undefined;
  private queryTimer: ReturnType<typeof setTimeout> | undefined;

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
    clearTimeout(this.queryTimer);
    super.disconnectedCallback();
  }

  start(vscode: VsCodeApi): void {
    this.vscode = vscode;
    vscode.postMessage({ type: MEMORY_EXPLORER_MESSAGE.ready });
  }

  handleMessage(message: MemoryExplorerExtensionMessage): void {
    switch (message.type) {
      case MEMORY_EXPLORER_MESSAGE.loading:
        this.busy = true;
        this.error = undefined;
        break;
      case MEMORY_EXPLORER_MESSAGE.state:
        this.busy = false;
        this.error = undefined;
        this.model = message.value;
        break;
      case MEMORY_EXPLORER_MESSAGE.error:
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
          <p class="eyebrow">SkillOps · Read-only</p>
          <h1>Agent Memory Explorer</h1>
          <p>Saved guidance Codex and Claude Code keep between sessions.</p>
        </header>
        ${this.error ? html`<div class="message message--error" role="alert">${this.error}</div>` : nothing}
        ${
          model == null
            ? html`<section class="loading" aria-busy="true">
                <span class="spinner"></span>Reading local memory stores…
              </section>`
            : this.renderExplorer(model)
        }
      </main>
    `;
  }

  private renderExplorer(model: MemoryExplorerViewModel): TemplateResult {
    const filters = model.filters;
    return html`
      <section class="toolbar">
        <input
          name="query"
          type="search"
          placeholder="Search names, content, project, or source"
          .value=${filters.query}
          @input=${(event: Event) =>
            this.sendFilters({ ...filters, query: (event.target as HTMLInputElement).value }, true)}
        />
        ${(['provider', 'project', 'scope'] as const).map(
          (key) => html`
            <select
              name=${key}
              aria-label=${key}
              @change=${(event: Event) =>
                this.sendFilters({
                  ...filters,
                  [key]: (event.target as HTMLSelectElement).value,
                } as MemoryFilters)}
            >
              ${OPTIONS[key].map(
                ([value, label]) =>
                  html`<option value=${value} ?selected=${filters[key] === value}>
                    ${label}
                  </option>`,
              )}
            </select>
          `,
        )}
      </section>
      <section class="explorer">
        <div class="explorer__list">
          ${
            model.rows.length
              ? html`<table>
                  <thead>
                    <tr>
                      <th scope="col">Agent</th>
                      <th scope="col">Memory</th>
                      <th scope="col">Project</th>
                      <th scope="col">Scope</th>
                      <th scope="col">Modified</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${model.rows.map(
                      (row) => html`
                        <tr
                          class=${row.id === model.selectedId ? 'selected' : ''}
                          tabindex="0"
                          aria-selected=${row.id === model.selectedId ? 'true' : 'false'}
                          @click=${() => this.select(row.id)}
                          @keydown=${(event: KeyboardEvent) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              this.select(row.id);
                            }
                          }}
                        >
                          <td>${row.agent}</td>
                          <td class="name">${row.name}</td>
                          <td>${row.project}</td>
                          <td>${row.scope}</td>
                          <td class="modified">${row.modified}</td>
                        </tr>
                      `,
                    )}
                  </tbody>
                </table>`
              : html`<p class="empty">No matching memories.</p>`
          }
        </div>
        <article class="explorer__preview" aria-live="polite">
          <h2>${model.preview.title}</h2>
          ${
            model.preview.details.length
              ? html`<p class="details">${model.preview.details.join(' · ')}</p>`
              : nothing
          }
          ${model.preview.source ? html`<code class="source">${model.preview.source}</code>` : nothing}
          ${this.renderExcerpts(model)}
          ${model.preview.emptyText ? html`<p class="empty">${model.preview.emptyText}</p>` : nothing}
        </article>
      </section>
      <footer>
        <p class="status" role="status" title=${model.warnings.join('\n')}>${model.status}</p>
        <div class="actions">
          <button type="button" class="secondary" ?disabled=${this.busy} @click=${this.refresh}>
            ${this.busy ? html`<span class="spinner"></span>Refreshing…` : 'Refresh'}
          </button>
          <button
            type="button"
            ?disabled=${model.selectedId == null}
            @click=${() =>
              model.selectedId &&
              this.vscode?.postMessage({
                type: MEMORY_EXPLORER_MESSAGE.openSource,
                id: model.selectedId,
              })}
          >
            Open Source
          </button>
        </div>
      </footer>
    `;
  }

  private renderExcerpts(model: MemoryExplorerViewModel): TemplateResult | typeof nothing {
    const excerpts = model.preview.excerpts;
    if (!excerpts.length) return nothing;
    return html`<div class="excerpts">
      ${excerpts.map(
        (excerpt, index) => html`
          ${
            excerpt.topic && excerpt.topic !== excerpts[index - 1]?.topic
              ? html`<p class="topic">${excerpt.topic}</p>`
              : nothing
          }
          <p class="guidance">• ${excerpt.guidance}</p>
        `,
      )}
    </div>`;
  }

  private select(id: string): void {
    this.vscode?.postMessage({ type: MEMORY_EXPLORER_MESSAGE.select, id });
  }

  private sendFilters(filters: MemoryFilters, debounce = false): void {
    clearTimeout(this.queryTimer);
    const send = (): void =>
      this.vscode?.postMessage({ type: MEMORY_EXPLORER_MESSAGE.filter, filters });
    if (debounce) this.queryTimer = setTimeout(send, 200);
    else send();
  }

  private readonly onMessage = (event: MessageEvent<MemoryExplorerExtensionMessage>): void => {
    this.handleMessage(event.data);
  };

  private readonly refresh = (): void => {
    this.vscode?.postMessage({ type: MEMORY_EXPLORER_MESSAGE.refresh });
  };
}
