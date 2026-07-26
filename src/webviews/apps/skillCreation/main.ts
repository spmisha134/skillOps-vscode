import { SkillCreationApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-skill-creation', SkillCreationApp);
const app = document.querySelector<SkillCreationApp>('skillops-skill-creation');
if (app != null) app.start(acquireVsCodeApi());
