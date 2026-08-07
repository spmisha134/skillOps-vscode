SkillOps for VS Code
====================

[![Build Status](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml/badge.svg)](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml?query=branch%3Amaster)
[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/spmisha134.skillops?label=VS%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)

SkillOps is a Visual Studio Code extension that creates repository-scoped skills for Codex, Claude Code, and Gemini CLI.
It generates platform-specific skill directories, keeps `SKILL.md` focused, and writes supporting references, scripts, and assets. Codex, Claude, and Gemini runs can also be reviewed with local run insights, previous Codex and Claude sessions can be resumed from the editor, and skills can be copied between platforms.

SkillOps works locally and does not upload project files, prompts, session logs, credentials, token usage, workspace metadata, or analytics.

![SkillOps Run Insights](media/skillops-analytics-toolbar.png)

SkillOps also reports Codex sessions that did not invoke a skill. These appear under `No skill`, while the Session dropdown provides the timestamped history for each separate session.

Useful links
------------

- [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)
  - Install SkillOps, review release details, and receive updates through Visual Studio Code.
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
  - Defines the user workflow, generated skill structure, and out-of-scope product behavior.
- [Architecture](docs/architecture/ARCHITECTURE.md)
  - Documents the boundaries between VS Code integration, skill generation, insights, and webview presentation.
- [Development and release runbook](docs/development/RUNBOOK.md)
  - Describes local verification, packaging, clean-profile testing, and release preparation.

How to install
--------------

Install [SkillOps from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops), or install it directly in Visual Studio Code:

```text
Visual Studio Code
→ Extensions
→ Search for "SkillOps"
→ Select SkillOps by spmisha134
→ Install
```

You can also install the extension from the command line:

```bash
code --install-extension spmisha134.skillops
```

Visual Studio Code automatically offers updates for Marketplace installations.

How to use
----------

Create a skill from the SkillOps Activity Bar view:

```text
SkillOps
→ Codex, Claude, or Gemini
→ Create Skill
```

The extension creates the selected platform's project skill directory (`.agents/skills/` for Codex, `.claude/skills/` for Claude, or `.gemini/skills/` for Gemini). A Codex skill contains:

```text
.agents/
  skills/
    <skill-name>/
      SKILL.md
      references/
        instructions.md
        validation.md
        examples.md
      scripts/
      assets/
      agents/
        openai.yaml
```

Review token usage and efficiency after a run:

```text
SkillOps
→ Codex, Claude, or Gemini
→ Show Run Insights
```

The same platform-grouped actions are available from the Explorer context menu:

![Open SkillOps from the VS Code Explorer context menu](media/skillops-menu.png)

All actions are also available from the Command Palette.

Run Insights scans recent local sessions for the selected platform and shows the token categories and structured activity exposed by that platform. Claude insights deduplicate assistant calls and merge subagent transcripts. Gemini insights use `.project_root` mappings and structured `activate_skill` calls. Skill runs are grouped by skill name; ordinary project sessions remain available under `No skill`, with separate timestamped history entries.

Run Insights reads Codex, Claude, and Gemini session files without modifying them. Configure non-default homes with `skillops.insights.codexHome`, `skillops.insights.claudeHome`, and `skillops.insights.geminiHome`.

Resume Session
--------------

Pick up a previous Codex or Claude conversation without hunting for its session ID:

```text
SkillOps
→ Codex or Claude
→ Resume Session
```

SkillOps lists the sessions recorded for the current workspace, most recent first. Each entry shows the task summary taken from the first user message, the skills invoked during the run, the last-modified time, the working directory, the short session ID, and — for Codex — total token usage. Search filters the list by task text, skill name, session ID, or working directory.

Selecting a session opens a new terminal in the session's recorded working directory and runs the resume command for that platform:

```bash
codex resume <session-id>      # Codex
claude --resume <session-id>   # Claude
```

If the recorded directory no longer exists, the workspace root is used instead. A session ID can also be copied to the clipboard rather than launched.

Claude adds three quick actions that do not target a listed session:

- **Continue** — `claude --continue` resumes the most recent session in the working directory.
- **Session picker** — `claude --resume` opens Claude's own interactive picker.
- **Named session** — `claude -n "<name>"` starts a new named session.

Sessions belonging to other projects, and Codex sessions without a resumable session ID, are ignored and reported as warnings. Session files are read only; the same `skillops.insights.codexHome` and `skillops.insights.claudeHome` settings locate non-default homes.

Copy Skills
-----------

Move an existing skill from one platform to another without rewriting it by hand:

```text
SkillOps
→ Copy Skills
```

Choose a source platform and a target platform, select one or more skills from the source `skills` directory, and copy. Copying is fully deterministic and local: no network call, model, or semantic interpretation is involved.

The conversion:

- rewrites `SKILL.md` front matter and the SkillOps-generated skill-root reference (for example `.agents/skills/<name>` → `.claude/skills/<name>`) while leaving user-authored prose untouched,
- writes `agents/openai.yaml` when the target is Codex, and drops the Codex-only agent metadata when it is not,
- preserves `references/`, `scripts/`, and `assets/` contents, directory structure, and executable file permissions.

Source skills are validated before anything is written. A skill is rejected when `SKILL.md` is missing, has no YAML front matter, or omits `name` or `description`; when the folder name is not normalized; when the directory or any entry is a symbolic link; or when Codex metadata is missing or invalid. Invalid skills are shown with the reason and cannot be selected.

When a skill of the same name already exists in the target, the conflict policy decides what happens: **ask** (prompt per conflict), **replace**, **rename** (write `<name>-2`, `<name>-3`, … instead), or **skip**. Writes are staged in a temporary directory and swapped into place, with the previous directory kept as a backup until the swap succeeds, so a failed copy does not leave a partial skill behind. All paths must stay inside the workspace folder. A per-skill summary reports what was copied, replaced, renamed, skipped, or failed.

Questions and Feedback?
-----------------------

Use [GitHub Issues](https://github.com/spmisha134/skillOps-vscode/issues) for bugs, workflow problems, and feature requests.

When reporting a problem, include:

- Visual Studio Code version
- SkillOps version
- operating system
- steps to reproduce
- expected and actual behavior

Contributing
------------

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and pull-request checklist. Before contributing, read:

- [AGENTS.md](AGENTS.md)
- [Product requirements](docs/product/PRODUCT_REQUIREMENTS.md)
- [Architecture](docs/architecture/ARCHITECTURE.md)

Keep pull requests focused. Include what changed, why it changed, and how it was verified.

How to build
------------

```bash
npm ci
npm run bundle
npm run package
```

The packaged artifact is created as `skillops-<version>.vsix` in the repository root.

How to run tests
----------------

Run the complete local check:

```bash
npm run check
```

Run individual checks with:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:webview
```

How to develop in Visual Studio Code
------------------------------------

1. Run `npm ci`.
2. Open this repository in Visual Studio Code 1.96 or newer.
3. Run `npm run bundle`.
4. Start the **Run SkillOps Extension** launch configuration.
5. Verify SkillOps in a disposable workspace.

Extension Verification
----------------------

Before publishing a new version, install the packaged VSIX in a clean Visual Studio Code profile and verify:

```text
SkillOps → Codex → Create Skill
SkillOps → Claude → Create Skill
SkillOps → Claude → Show Run Insights
SkillOps → Gemini → Create Skill
SkillOps → Gemini → Show Run Insights
SkillOps → Codex → Show Run Insights
SkillOps → Codex → Resume Session
SkillOps → Claude → Resume Session
SkillOps → Copy Skills
```

Also verify the Command Palette and Explorer context-menu entries, generated skill contents, duplicate handling, Run Insights states, session listing and terminal launch, skill copy conflict policies, supported themes, resizing, and keyboard navigation.

Release
-------

SkillOps is published on the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops) with the extension identifier `spmisha134.skillops`.
Release preparation and clean-profile verification steps are maintained in the [development and release runbook](docs/development/RUNBOOK.md).

License
-------

Licensed under the [Apache License, Version 2.0](LICENSE).
