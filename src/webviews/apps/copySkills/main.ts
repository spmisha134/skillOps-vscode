import { CopySkillsApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-copy-skills', CopySkillsApp);
const app = document.querySelector<CopySkillsApp>('skillops-copy-skills');
if (app != null) app.start(acquireVsCodeApi());
