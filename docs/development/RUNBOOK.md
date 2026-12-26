# Development and Release Runbook

## Prerequisites

- Node.js 20 or newer
- npm
- VS Code 1.96 or newer

## Checks

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:webview
npm run bundle
npm run package
```

The VSIX is created at the repository root. Production bundling excludes source maps; `.vscodeignore` excludes source, tests, fixtures, documentation, development configuration, and local data.

End users should install the published extension from the
[Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)
or run:

```bash
code --install-extension spmisha134.skillops
```

The local VSIX installation below is for clean-profile verification before a new version is published.

## Manual clean-profile verification

1. Create a disposable VS Code profile.
2. Install the generated VSIX with **Extensions: Install from VSIX...**.
3. Open a disposable multi-root workspace.
4. Verify every Command Palette command, and that the Activity Bar view and the Explorer
   right-click SkillOps menu show the same entries: for Codex and Claude, Safety Rules…,
   Sessions → New / Resume / Fork, Skills → Create / Validate, Show Memory, Show Run Insights;
   for Gemini, Safety Rules…, Skills → Create / Validate, Show Run Insights; then Copy Skills.
   Agent Settings & Safety is in the Command Palette only.
5. Create Codex, Claude, and Gemini skills, compare their contents with the fixtures, and confirm
   each passes validation. Break a skill and confirm Validate Skills reports it in the summary and
   the Problems panel, and that Select all and a right-clicked skill pre-selection work.
6. Start, resume, and fork a Codex and a Claude session with a model and an access level; confirm
   the previewed command is the one launched and forks open in the workspace.
7. Confirm duplicate creation is rejected and cancellation writes nothing.
8. Point `skillops.insights.codexHome`, `skillops.insights.claudeHome`, and
   `skillops.insights.geminiHome` to representative synthetic sessions.
9. For each provider, verify skill runs, the metrics table, latest context, Codex limits and
   credits, prompt history, `No skill`, malformed lines, empty state, warnings, and
   refresh. Verify light, dark, high-contrast dark, and high-contrast light themes, resizing, and
   keyboard navigation across both webviews.
10. Inspect the VSIX contents and confirm no sessions, credentials, test fixtures, or source maps are included.

## Post-publication verification

After an authorized release, confirm that the Marketplace page lists the expected version and that
a clean Visual Studio Code profile can install `spmisha134.skillops`. Repeat the menu checks against
the Marketplace build.

Do not publish, tag, or push a release without explicit authorization.
