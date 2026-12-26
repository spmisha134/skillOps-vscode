import { AgentSettingsApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-agent-settings', AgentSettingsApp);
const app = document.querySelector<AgentSettingsApp>('skillops-agent-settings');
if (app != null) app.start(acquireVsCodeApi());
