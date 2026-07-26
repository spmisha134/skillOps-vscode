import { RunInsightsApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-run-insights', RunInsightsApp);

const app = document.querySelector<RunInsightsApp>('skillops-run-insights');
if (app == null) throw new Error('Run Insights app element was not found.');

app.start(acquireVsCodeApi());
document.getElementById('refresh')?.addEventListener('click', () => app.requestRefresh());
