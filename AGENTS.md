# SkillOps for VS Code - Agent Guide

## Prerequisites

- Node.js 20 or newer
- npm
- VS Code 1.96 or newer for manual extension testing

Install dependencies with:

```bash
npm ci
```

## Product Overview

SkillOps is a local-only VS Code extension that:

1. creates and validates repository-scoped skills for Codex, Claude Code, and Gemini CLI;
2. displays local Codex, Claude, and Gemini run insights;
3. copies and converts skills between supported platforms;
4. starts, resumes, and forks local Codex and Claude sessions in a new terminal, with a chosen model and access level;
5. browses saved Codex and Claude memories, read-only;
6. adds reviewed, revertible safety rules and settings to each agent's native configuration.

It is kept at feature parity with the IntelliJ plugin (`skillOps-intellij`). When porting a feature, match its behaviour, labels, and messages unless VS Code has a native equivalent.

Generated skills are created under:

```text
.agents/skills/<skill-name>/   # Codex
.claude/skills/<skill-name>/   # Claude Code
.gemini/skills/<skill-name>/   # Gemini CLI
```

Generated content, naming, session parsing, metrics, warnings, and empty/error states are defined by the product requirements and focused tests. Implement them with native VS Code patterns.

Telemetry, cloud synchronization, hosted AI generation, accounts, and paid features are out of scope.

## Menu Registration

SkillOps has one menu, reached two ways: the Activity Bar **SkillOps** view and the Explorer right-click **SkillOps** submenu. They must stay identical, and match the IntelliJ plugin's `Tools → SkillOps` layout.

- `src/menu/skillOpsMenu.ts` is the single definition. The sidebar tree is built from it.
- The Explorer submenu is declared in `package.json` (`contributes.submenus` and `contributes.menus`). Change both files together.
- `test/unit/contributionContracts.test.ts` fails when the two menus differ, a submenu is orphaned, or a command is registered in one place and not the other. Keep it passing; do not weaken it.
- Every new command also needs a `Commands` constant, a `package.json` command with its `SkillOps: <Platform>` category and icon, and registration in `src/container.ts`.
- Agent Settings & Safety is deliberately a Command Palette command only (IntelliJ registers it for Find Action, in no menu). Keep it out of `contributes.menus`; the contract test checks this.

Every menu change, whether an entry comes, goes, moves, or is renamed, also updates:

- `README.md`: the **Find a command** action table, the feature's how-to section, and `media/menus.png` if it no longer matches;
- `docs/product/PRODUCT_REQUIREMENTS.md`: the Menu section;
- `docs/architecture/ARCHITECTURE.md`, when the structure changes;
- `docs/development/RUNBOOK.md`: the clean-profile verification steps;
- `CHANGELOG.md` and the release notes for the version (`docs/development/RELEASE_NOTES_<version>.md`);
- the menu screenshots under `media/`, or a note in the release notes that they need retaking.

## Architecture Overview

The extension keeps VS Code APIs at the boundary.

**Extension composition**

- `src/extension.ts` is the activation entry point.
- `src/container.ts` creates long-lived commands and webview providers and owns their disposal.
- `src/commands/` contains VS Code command classes.
- `src/sidebar/` contains the static Activity Bar launcher.
- `src/system/` contains focused host utilities.

**Product domains**

- `src/skills/` owns skill models, generation, input, filesystem writing, and templates.
- `src/skills/copy/` owns cross-platform skill discovery, conversion, validation, and atomic writing.
- `src/sessions/` owns Codex and Claude session discovery, resume command construction, and terminal launch.
- `src/insights/` owns run models, parsing, usage extraction, analysis, session discovery, settings, and report construction.
- `src/memory/` owns read-only Codex and Claude memory discovery, safe source reading, and preview excerpts.
- `src/agentConfig/` owns agent discovery, safety-rule compilation, prompt reduction, default-model edits, and the atomic, revertible configuration writer. `agentConfigWorkflows.ts` is its VS Code input-flow boundary, like `skills/skillInput.ts`.
- `src/webviews/skillCreation/` owns the typed skill-creation protocol and provider.
- `src/webviews/copySkills/` owns the typed copy-skills protocol and panel provider.
- `src/webviews/resumeSession/` owns the typed resume-session protocol, provider, and view-model mapping.
- `src/webviews/runInsights/` owns the typed protocol, registration descriptor, provider, and view-model mapping.
- `src/webviews/memoryExplorer/` and `src/webviews/agentSettings/` own the Memory Explorer and Agent Settings & Safety protocols, providers, and view-model mapping.
- `src/webviews/apps/` owns the Lit browser apps, HTML, CSS, and render components.

Pure generation, parsing, matching, metrics, and view-model code must not import `vscode`. The webview imports only shared message contracts and has no extension-host or filesystem dependency.

Webview UI uses Lit custom elements and templates, scoped typed messages, explicit listener cleanup, and VS Code theme variables. Do not return to manual `createElement` rendering or inline HTML in the extension host.

## Where to Look by Change Type

| Change area                | Start here                                                     |
| -------------------------- | -------------------------------------------------------------- |
| Activation and composition | `src/extension.ts`, `src/container.ts`                         |
| Command implementations    | `src/commands/`                                                |
| Shared host utilities      | `src/system/`                                                  |
| Activity Bar launcher      | `src/sidebar/`                                                 |
| Skill generation behavior  | `src/skills/generation/skillGenerator.ts`                      |
| Skill domain models        | `src/skills/models/`                                           |
| Ordered write execution    | `src/skills/skillPlanExecutor.ts`                              |
| VS Code filesystem adapter | `src/skills/skillWriter.ts`                                    |
| Skill copy conversion      | `src/skills/copy/platformSkillConverter.ts`                    |
| Skill copy orchestration   | `src/skills/copy/skillCopyService.ts`                          |
| SkillOps menu (both)       | `src/menu/skillOpsMenu.ts`, `package.json`                     |
| Codex session resume       | `src/sessions/codexSessionService.ts`                          |
| Claude session resume      | `src/sessions/claudeSessionService.ts`                         |
| Session command strings    | `src/sessions/resumeCommands.ts`                               |
| Model and access choices   | `src/sessions/permissions.ts`, `src/sessions/sessionModels.ts` |
| Prompt filtering           | `src/sessions/codexPromptSummary.ts`, `src/insights/claude/`   |
| Skill validation rules     | `src/skills/validation/`                                       |
| Run Insights metrics table | `src/insights/presentation/`                                   |
| Memory discovery           | `src/memory/`                                                  |
| Memory Explorer webview    | `src/webviews/memoryExplorer/`                                 |
| Safety rules and settings  | `src/agentConfig/`                                             |
| Agent Settings webview     | `src/webviews/agentSettings/`                                  |
| Generated templates        | `src/skills/templates/`                                        |
| Codex session discovery    | `src/insights/session/`                                        |
| JSONL parsing              | `src/insights/parser/`                                         |
| Token and rate-limit usage | `src/insights/usage/`                                          |
| Skill matching and metrics | `src/insights/analysis/`                                       |
| Run domain models          | `src/insights/models/`                                         |
| Report-building service    | `src/insights/insightsService.ts`                              |
| Skill Creation webview     | `src/webviews/skillCreation/`                                  |
| Copy Skills webview        | `src/webviews/copySkills/`                                     |
| Resume Session webview     | `src/webviews/resumeSession/`                                  |
| Shared webview HTML host   | `src/webviews/webviewHtml.ts`                                  |
| Webview host and protocol  | `src/webviews/runInsights/`                                    |
| Browser applications       | `src/webviews/apps/`                                           |
| Product behavior           | `docs/product/PRODUCT_REQUIREMENTS.md`                         |
| Architecture               | `docs/architecture/ARCHITECTURE.md`                            |
| Build and release          | `docs/development/RUNBOOK.md`                                  |

## Module Structure

```text
src/
  agentConfig/  agent discovery, safety rules, and revertible config writes
  commands/     VS Code command classes
  insights/     Codex Run Insights domain and services
  memory/       read-only agent memory discovery
  menu/         the shared SkillOps menu definition
  sessions/     Codex and Claude session domain (new, resume, fork)
  sidebar/      static Activity Bar launcher
  skills/       skill creation and cross-platform copy domain
  system/       focused extension-host utilities
  webviews/     providers, protocols, and browser apps
  container.ts  lifecycle and dependency composition
  extension.ts  activation entry point
test/
  unit/         fast behavior tests
  fixtures/     representative inputs and expected results
docs/           product, architecture, and release documentation
```

Keep the structure proportional to the product: top-level product domains, command classes, explicit lifecycle composition, and protocol-driven webviews. Do not add infrastructure that SkillOps does not need, including decorators, telemetry, accounts, environment providers, or a large service locator.

Use named constants for repeated product contracts such as command IDs, configuration keys, generated paths, event names, schema aliases, warning thresholds, and webview assets. Do not extract incidental one-use text solely to eliminate every string literal.

Prefer immutable transformation pipelines (`map`, `flatMap`, `filter`, `find`, and `reduce`) for parsing, extraction, grouping, and calculations. Keep sequential filesystem effects ordered, but do not use mutable counters or index-driven traversal when a promise reduction or recursive graph traversal expresses the behavior more directly.

## Build and Validation

**Format:**

```bash
npm run format
```

**Lint and type-check:**

```bash
npm run lint
npm run typecheck
```

**Run tests:**

```bash
npm test
npm run test:webview
```

**Bundle and package:**

```bash
npm run bundle
npm run package
```

**Full local check:**

```bash
npm run check
```

The packaged artifact is `skillops-<version>.vsix`.

## Running the Extension Locally

1. Run `npm run bundle`.
2. Open this repository in VS Code.
3. Start the `Run SkillOps Extension` launch configuration.
4. Verify every SkillOps command in a disposable workspace.

Before publishing, install the VSIX in a clean VS Code profile and complete `docs/development/RUNBOOK.md`.

## Development Rules

- Read `README.md`, the product requirements, and the architecture before changing behavior.
- Prefer the product requirements and focused tests over stale documentation.
- Preserve generated paths and file contents unless the product specification changes.
- Keep activation thin and domain transformations deterministic.
- Never overwrite an existing skill.
- Never write outside the selected workspace during skill creation.
- Codex, Claude, and Gemini session access is read-only.
- Validate session IDs before building any terminal command, and sanitize model and access values from webviews.
- Treat JSONL and all webview values as untrusted.
- Keep the webview offline with a strict Content Security Policy and nonce-protected scripts.
- Do not log prompts, session contents, secrets, or complete local paths.
- Never commit real Codex sessions, local generated skills, credentials, complete local paths, or screenshots containing private prompts or session identifiers.
- Do not add telemetry, remote services, or runtime network calls.
- Add focused tests and fixtures for behavior changes.
- Do not publish, tag, or push a release unless explicitly requested.

After changes, report:

- what changed and why;
- tests and packaging checks run;
- remaining manual verification gaps.

## Dependency Management

Dependencies are declared in `package.json` and locked in `package-lock.json`.

Before adding a dependency:

- prefer the VS Code, Node.js, and browser APIs already available;
- keep runtime dependencies to a minimum;
- confirm it does not introduce telemetry or network behavior;
- keep pure product code testable without the extension host.

After dependency changes, run:

```bash
npm run check
npm audit --omit=dev
npm run package
```
