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

1. creates repository-scoped skills for Codex, Claude Code, and Gemini CLI;
2. displays local Codex run insights;
3. copies and converts skills between supported platforms;
4. resumes local Codex and Claude sessions in a new terminal.

Generated skills are created under:

```text
.agents/skills/<skill-name>/   # Codex
.claude/skills/<skill-name>/   # Claude Code
.gemini/skills/<skill-name>/   # Gemini CLI
```

Generated content, naming, session parsing, metrics, warnings, and empty/error states are defined by the product requirements and focused tests. Implement them with native VS Code patterns.

Skill validation, Claude/Gemini analytics, telemetry, cloud synchronization, hosted AI generation, accounts, and paid features are out of scope.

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
- `src/webviews/skillCreation/` owns the typed skill-creation protocol and provider.
- `src/webviews/copySkills/` owns the typed copy-skills protocol and panel provider.
- `src/webviews/resumeSession/` owns the typed resume-session protocol, provider, and view-model mapping.
- `src/webviews/runInsights/` owns the typed protocol, registration descriptor, provider, and view-model mapping.
- `src/webviews/apps/` owns the Lit browser apps, HTML, CSS, and render components.

Pure generation, parsing, matching, metrics, and view-model code must not import `vscode`. The webview imports only shared message contracts and has no extension-host or filesystem dependency.

Webview UI uses Lit custom elements and templates, scoped typed messages, explicit listener cleanup, and VS Code theme variables. Do not return to manual `createElement` rendering or inline HTML in the extension host.

## Where to Look by Change Type

| Change area                | Start here                                  |
| -------------------------- | ------------------------------------------- |
| Activation and composition | `src/extension.ts`, `src/container.ts`      |
| Command implementations    | `src/commands/`                             |
| Shared host utilities      | `src/system/`                               |
| Activity Bar launcher      | `src/sidebar/`                              |
| Skill generation behavior  | `src/skills/generation/skillGenerator.ts`   |
| Skill domain models        | `src/skills/models/`                        |
| Ordered write execution    | `src/skills/skillPlanExecutor.ts`           |
| VS Code filesystem adapter | `src/skills/skillWriter.ts`                 |
| Skill copy conversion      | `src/skills/copy/platformSkillConverter.ts` |
| Skill copy orchestration   | `src/skills/copy/skillCopyService.ts`       |
| Codex session resume       | `src/sessions/codexSessionService.ts`       |
| Claude session resume      | `src/sessions/claudeSessionService.ts`      |
| Resume command strings     | `src/sessions/resumeCommands.ts`            |
| Generated templates        | `src/skills/templates/`                     |
| Codex session discovery    | `src/insights/session/`                     |
| JSONL parsing              | `src/insights/parser/`                      |
| Token and rate-limit usage | `src/insights/usage/`                       |
| Skill matching and metrics | `src/insights/analysis/`                    |
| Run domain models          | `src/insights/models/`                      |
| Report-building service    | `src/insights/insightsService.ts`           |
| Skill Creation webview     | `src/webviews/skillCreation/`               |
| Copy Skills webview        | `src/webviews/copySkills/`                  |
| Resume Session webview     | `src/webviews/resumeSession/`               |
| Shared webview HTML host   | `src/webviews/webviewHtml.ts`               |
| Webview host and protocol  | `src/webviews/runInsights/`                 |
| Browser applications       | `src/webviews/apps/`                        |
| Product behavior           | `docs/product/PRODUCT_REQUIREMENTS.md`      |
| Architecture               | `docs/architecture/ARCHITECTURE.md`         |
| Build and release          | `docs/development/RUNBOOK.md`               |

## Module Structure

```text
src/
  commands/     VS Code command classes
  insights/     Codex Run Insights domain and services
  sessions/     Codex and Claude session resume domain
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
- Codex session access is read-only.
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
