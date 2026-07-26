import { html, nothing, type TemplateResult } from 'lit';
import type { RunViewModel } from '../../../runInsights/protocol';
import { renderMetricGrid } from './metricGrid';

export function renderRunDetails(run: RunViewModel): TemplateResult {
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
