import { ResumeSessionApp } from './app';

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

customElements.define('skillops-resume-session', ResumeSessionApp);
const app = document.querySelector<ResumeSessionApp>('skillops-resume-session');
if (app != null) app.start(acquireVsCodeApi());
