import { html, nothing, type TemplateResult } from 'lit';
import type { RunViewModel } from '../../../runInsights/protocol';
import { renderMetricGrid } from './metricGrid';

export interface RunDetailActions {
  readonly resume: (run: RunViewModel) => void;
  readonly copySessionId: (sessionId: string) => void;
}

function renderSession(run: RunViewModel, actions: RunDetailActions): TemplateResult {
  if (run.sessionId == null) {
    return html`
      <section class="run__session" aria-labelledby="session-heading">
        <h2 id="session-heading" class="section-heading">Session</h2>
        <p class="run__session-empty">This transcript does not record a resumable session ID.</p>
      </section>
    `;
  }

  return html`
    <section class="run__session" aria-labelledby="session-heading">
      <h2 id="session-heading" class="section-heading">Session</h2>
      <div class="run__session-row">
        <code class="run__session-id" title=${run.sessionId}>${run.sessionId}</code>
        <div class="run__session-actions">
          <button
            class="button button--secondary"
            type="button"
            @click=${() => actions.copySessionId(run.sessionId as string)}
          >
            Copy ID
          </button>
          ${
            run.resumeCommand == null
              ? nothing
              : html`<button
                  class="button button--primary"
                  type="button"
                  title=${run.resumeCommand}
                  @click=${() => actions.resume(run)}
                >
                  Resume session
                </button>`
          }
        </div>
      </div>
      ${
        run.resumeCommand == null
          ? html`<p class="run__session-empty">Resuming is not supported for this platform.</p>`
          : html`<code class="run__session-command">${run.resumeCommand}</code>`
      }
    </section>
  `;
}

export function renderRunDetails(run: RunViewModel, actions: RunDetailActions): TemplateResult {
  return html`
    <article class="run">
      <header class="run__header">
        <div>
          <p class="section-label">Selected run</p>
          <div class="run__skills">
            ${run.skillNames.map((skill) => html`<span class="skill-badge">${skill}</span>`)}
          </div>
        </div>
        <time class="run__time">${run.updated}</time>
      </header>
      ${
        run.command == null
          ? nothing
          : html`
              <section class="run__command" aria-labelledby="command-heading">
                <h2 id="command-heading" class="section-heading">Invocation</h2>
                <code>${run.command}</code>
              </section>
            `
      }
      ${renderSession(run, actions)}
      <div class="run__sections">
        <section class="metric-section" aria-labelledby="tokens-heading">
          <p class="section-label">Usage</p>
          <h2 id="tokens-heading" class="section-heading">Token breakdown</h2>
          ${renderMetricGrid(run.tokens)}
        </section>
        <section class="metric-section" aria-labelledby="efficiency-heading">
          <p class="section-label">Performance</p>
          <h2 id="efficiency-heading" class="section-heading">Efficiency signals</h2>
          ${renderMetricGrid(run.efficiency)}
        </section>
      </div>
      ${
        run.notes.length === 0
          ? nothing
          : html`
              <section class="observations" aria-labelledby="observations-heading">
                <div class="section-header">
                  <div>
                    <p class="section-label">Review</p>
                    <h2 id="observations-heading" class="section-heading">Observations</h2>
                  </div>
                  <span class="count-badge">${run.notes.length}</span>
                </div>
                <ul class="observations__list">
                  ${run.notes.map(
                    (note) => html`
                      <li class="observation">
                        <span class="observation__marker" aria-hidden="true"></span>
                        <div>
                          <p class="observation__title">${note.warning}</p>
                          ${
                            note.advice
                              ? html`<p class="observation__advice">${note.advice}</p>`
                              : nothing
                          }
                        </div>
                      </li>
                    `,
                  )}
                </ul>
              </section>
            `
      }
    </article>
  `;
}
