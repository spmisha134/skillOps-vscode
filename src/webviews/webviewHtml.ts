import type { Uri, WebviewPanel } from 'vscode';
import { Uri as VscodeUri, workspace } from 'vscode';
import { createNonce } from '../system/nonce';

export const WEBVIEW_ROOT = ['dist', 'webview'] as const;

/** Bundled asset file names produced by `scripts/build.mjs` for one webview app. */
export interface WebviewAssets {
  readonly template: string;
  readonly stylesheet: string;
  readonly script: string;
}

/** Fills the CSP, nonce, and asset placeholders shared by every SkillOps panel. */
export const renderWebviewHtml = async (
  panel: WebviewPanel,
  extensionUri: Uri,
  assets: WebviewAssets,
): Promise<string> => {
  const root = VscodeUri.joinPath(extensionUri, ...WEBVIEW_ROOT);
  const template = new TextDecoder().decode(
    await workspace.fs.readFile(VscodeUri.joinPath(root, assets.template)),
  );
  return template
    .replaceAll('{{CSP_SOURCE}}', panel.webview.cspSource)
    .replaceAll('{{NONCE}}', createNonce())
    .replaceAll(
      '{{STYLESHEET_URI}}',
      panel.webview.asWebviewUri(VscodeUri.joinPath(root, assets.stylesheet)).toString(),
    )
    .replaceAll(
      '{{SCRIPT_URI}}',
      panel.webview.asWebviewUri(VscodeUri.joinPath(root, assets.script)).toString(),
    );
};
