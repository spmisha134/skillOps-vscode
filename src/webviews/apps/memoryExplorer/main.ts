import { MemoryExplorerApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-memory-explorer', MemoryExplorerApp);
const app = document.querySelector<MemoryExplorerApp>('skillops-memory-explorer');
if (app != null) app.start(acquireVsCodeApi());
