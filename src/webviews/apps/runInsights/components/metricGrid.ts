import { html, type TemplateResult } from 'lit';
import type { MetricViewModel } from '../../../runInsights/protocol';

export function renderMetricGrid(metrics: readonly MetricViewModel[]): TemplateResult {
  return html`
    <dl class="metrics">
      ${metrics.map(
        (metric) => html`
          <div class="metric">
            <dd class="metric__value">${metric.value}</dd>
            <dt class="metric__label">${metric.label}</dt>
          </div>
        `,
      )}
    </dl>
  `;
}
