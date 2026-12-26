SkillOps for VS Code
====================

[![Build Status](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml/badge.svg)](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml?query=branch%3Amaster)
[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/spmisha134.skillops?label=VS%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)

SkillOps brings repository skills, local session history, run metrics, saved memories, and native agent settings into Visual Studio Code. It works with Codex, Claude Code, and Gemini CLI, and matches the [SkillOps plugin for IntelliJ IDEA](https://plugins.jetbrains.com/plugin/32994-skillops) feature for feature.

SkillOps works locally and does not upload project files, prompts, session logs, credentials, token usage, workspace metadata, or analytics.

![Codex Run Insights showing token breakdown, efficiency signals, and the metrics table](media/run-insights.png)

What you can do
---------------

| Feature                       | What it gives you                                                                                                                                       | Codex | Claude | Gemini |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | :---: | :----: | :----: |
| **Skills → Create, Validate** | Generate a well-structured skill in the right folder, then check any skill against the same rules as IntelliJ, with problems in the Problems panel.     |   ✓   |   ✓    |   ✓    |
| **Sessions → New**            | Start a fresh conversation in a terminal straight away, with the model and access level you pick.                                                       |   ✓   |   ✓    |        |
| **Sessions → Resume**         | Find yesterday's task by its latest prompt, skill, or ID and continue it with its context intact.                                                       |   ✓   |   ✓    |        |
| **Sessions → Fork**           | Take a session from any project into this workspace as a separate conversation, to try a second approach without touching the original.                 |   ✓   |   ✓    |        |
| **Show Run Insights**         | See what a run cost: tokens, cache use, latest context, Codex rate limits and credits, turns, tools, and the prompts you sent.                          |   ✓   |   ✓    |   ✓    |
| **Show Memory**               | Read the notes the agent saved for future sessions, find where an odd suggestion comes from, and open the source. Read-only.                            |   ✓   |   ✓    |        |
| **Safety Rules…**             | Block `git push`, destructive Git, a command prefix, or (Claude) edits to protected files, in the agent's own config, after reviewing the exact change. |   ✓   |   ✓    |   ✓    |
| **Copy Skills**               | Convert skills between Codex, Claude, and Gemini without rewriting them.                                                                                |   ✓   |   ✓    |   ✓    |
| **Agent Settings & Safety**   | One overview of installed agents and their config files; allow a routine command, set a default model, or revert the last SkillOps change.              |   ✓   |   ✓    |   ✓    |

Every launch shows the exact command before it runs, every configuration change is reviewed first and can be reverted, and session files are only ever read.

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

Every action lives in one SkillOps menu, reached two ways:

- **Activity Bar:** click the **SkillOps** icon to open a tree of every action, grouped by agent.
- **Explorer:** right-click a folder or file and choose **SkillOps**. If you right-click inside a skill, **Skills → Validate Skills** pre-selects it.

Both show the same entries, with **Sessions** and **Skills** as submenus under each agent:

![SkillOps Activity Bar view with Codex, Claude, and Gemini groups, the Sessions and Skills submenus, Show Memory, Show Run Insights, and Copy Skills](media/menus.png)

```text
SkillOps
├── Codex
│   ├── Safety Rules…
│   ├── Sessions → New Session · Resume Session · Fork Session
│   ├── Skills   → Create Skill · Validate Skills
│   ├── Show Memory
│   └── Show Run Insights
├── Claude
│   ├── Safety Rules…
│   ├── Sessions → New Session · Resume Session · Fork Session
│   ├── Skills   → Create Skill · Validate Skills
│   ├── Show Memory
│   └── Show Run Insights
├── Gemini
│   ├── Safety Rules…
│   ├── Skills   → Create Skill · Validate Skills
│   └── Show Run Insights
└── Copy Skills
```

Every action is also in the Command Palette (Cmd+Shift+P / Ctrl+Shift+P): type `SkillOps` to see them, grouped as `SkillOps: Codex`, `SkillOps: Claude`, `SkillOps: Gemini`, and `SkillOps`. **Agent Settings & Safety** is in the Command Palette only, as it is a Find Action entry in IntelliJ.

Create a skill:

```text
SkillOps
→ Codex, Claude, or Gemini
→ Skills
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

The new skill is validated straight away, and any problems are reported.

Validate skills
---------------

```text
SkillOps
→ Codex, Claude, or Gemini
→ Skills
→ Validate Skills
```

SkillOps lists the skills under that platform's skills folder; choose the ones to check, or tick the box at the top to select them all. Right-clicking inside a skill folder pre-selects it. Each skill is checked for its location, `SKILL.md` and its front matter (`name`, a non-blank `description`), size, the `references/` files, project-instruction discovery (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`), and a normalized folder name. `agents/openai.yaml` is Codex metadata, so it is required and checked for Codex skills only. Results appear in a summary and in the **Problems** panel. Validation only reads files.

Sessions
--------

Start, resume, or fork a Codex or Claude conversation from the editor:

```text
SkillOps
→ Codex or Claude
→ Sessions
→ New Session, Resume Session, or Fork Session
```

![Resume Codex Session with Model and Access choices, search, and session cards with Resume and Copy ID](media/resume.png)

Every launch lets you choose a **model** and an **access** level, and shows the exact command before it runs. The text under **Access** explains what the selected level allows. The model list comes from Codex's local model cache (`~/.codex/models_cache.json`) or Claude's aliases (`sonnet`, `opus`, `haiku`, `opusplan`); any other model name can be typed, and **No model override** keeps your configured model. Access options range from keeping the session's saved settings, through asking before edits or reviewing requests automatically, to read-only inspection. The options that skip every check are marked dangerous.

**New Session** — use it for a separate task, such as reviewing a module for the first time. It opens a terminal in the workspace straight away, without scanning existing sessions.

```bash
codex [access] [--model <model>]
claude [--model <model>] [access]
```

**Resume Session** — use it to pick up a task you already started here. For example, search for `login` to find yesterday's login investigation and continue with the context already in that conversation. It lists the sessions recorded for the current workspace, most recent first. Each card shows the latest prompt as its task, the short session ID, the model, the time, the skills invoked (or **No skill**), Codex token usage, the working directory, and the exact command, with **Resume** and **Copy ID** buttons. The command updates as you change the model or access. Search filters by task text, skill name, session ID, or working directory. Resuming opens a terminal in the session's recorded working directory, or the workspace root if that directory no longer exists:

```bash
codex [access] resume [--model <model>] <session-id>
claude [--model <model>] [access] --resume <session-id>
```

**Fork Session** — use it to try a second approach, or to bring an investigation from another project into this one. It lists sessions from every project and forks the chosen one into the current workspace as a separate conversation, leaving the original unchanged and resumable on its own:

```bash
codex [access] fork --cd <workspace> [--model <model>] <session-id>
claude [--model <model>] [access] --resume <session-id> --fork-session
```

A forked Codex session is labelled **Fork of** its parent and is listed in, and resumed from, its own project under its own ID. A Claude transcript that starts with another session's messages is labelled **Continued from** that session, because Claude does not record whether it was a fork. Codex subagent sessions are hidden; open their parent session instead. Session IDs are checked before any command reaches a terminal, and a session ID can also be copied to the clipboard.

Claude's Resume Session adds three shortcuts that do not target a listed session:

- **Continue Most Recent** — `claude --continue` resumes the newest session in the working directory.
- **Open Claude Session Picker** — `claude --resume` opens Claude's own interactive picker.
- **Resume Named Session** — `claude --resume "<name>"` resumes a session started with `claude -n <name>`.

Sessions belonging to other projects (outside Fork), and Codex sessions without a resumable session ID, are ignored and reported in a short notice above the list. The notice fades after a few seconds, or close it with ×; changing the model or access level does not bring it back. Unreadable transcript lines, usually from a session that was still being written, are summarized in one line. Session files are read only; the same `skillops.insights.codexHome` and `skillops.insights.claudeHome` settings locate non-default homes.

Run Insights
------------

Review token usage and efficiency after a run:

```text
SkillOps
→ Codex, Claude, or Gemini
→ Show Run Insights
```

Run Insights scans recent local sessions for the selected platform (250 by default, `skillops.insights.maxSessionsToScan`) and shows the token categories and structured activity exposed by that platform. Pick a skill (or **No skill**) and a session, then read:

- **Token breakdown** — total, input, output, cached, cache write, reasoning, latest context, and, for Codex, rate-limit use.
- **Efficiency signals** — output/input ratio, share of cached input, share of reasoning output, and searches.
- **All metrics** — every value in one table, with a **What it means** column explaining it.

For a Codex or Claude run, **Resume session** continues it in a terminal and **Copy ID** copies its session ID; the exact `resume` command is shown above the cards. The metrics table covers:

- **Session tokens** — cumulative input, output, cached input, cache write, reasoning, and tool tokens.
- **Latest context** (Codex) or **Latest assistant call** (Claude) — the size of the most recent snapshot, kept separate from the cumulative total, and the context capacity left when the provider reports its window.
- **Limits and credits** (Codex) — 5-hour and weekly limit usage with reset times, plan, and credit balance.
- **Session and activity** — model, duration, turns, searches, and tool calls.

"Updated" is the time of the run's latest recorded event, not the file's modification time. The run's prompts are listed in order, without the text Codex or Claude adds on its own (skill injections, interruption notices, reminders). Claude insights deduplicate assistant calls and merge subagent transcripts. Codex subagent sessions are hidden; open their parent session instead. Gemini insights use `.project_root` mappings and structured `activate_skill` calls. Skill runs are grouped by skill name; ordinary project sessions remain available under `No skill`, with separate timestamped history entries.

Transcripts are streamed and parsed a few at a time, and a refresh or closing the panel cancels a scan in progress. Run Insights reads Codex, Claude, and Gemini session files without modifying them. Configure non-default homes with `skillops.insights.codexHome`, `skillops.insights.claudeHome`, and `skillops.insights.geminiHome`.

Agent Memory Explorer
---------------------

```text
SkillOps
→ Codex or Claude
→ Show Memory
```

See the guidance Codex and Claude Code saved for future sessions. If Claude keeps suggesting an old test command, search for that command to see whether a saved note mentions it and where the note came from. The explorer reads Codex memories under `<codexHome>/memories` and `memories_v2` and Claude memories under `<claudeHome>/projects/<project>/memory` (plus a configured `autoMemoryDirectory`). Filter by agent, project, and scope, preview the guidance without code blocks or storage metadata, and open the source file. It never changes a memory; symbolic links, binary files, files over 2 MiB, and invalid UTF-8 are refused.

Safety Rules and Agent Settings
-------------------------------

```text
SkillOps
→ Codex, Claude, or Gemini
→ Safety Rules…
```

Restrict an action you want to handle yourself. Choose **No Git Push** to keep publishing commits in your hands, **No Destructive Git** for `git reset --hard`, `git clean`, `git restore`, and similar commands, or **Custom Restriction** for one exact command prefix such as `npm publish`. In Claude, **Protected Files**, **Protected Directories**, and **Sensitive Files** restrict its file tools for paths inside the project. SkillOps shows the rule, scope, coverage, and the exact native entry before anything is written:

| Agent  | Current project                    | User settings                      |
| ------ | ---------------------------------- | ---------------------------------- |
| Codex  | `.codex/rules/skillops.rules`      | `<codexHome>/rules/skillops.rules` |
| Claude | `.claude/settings.local.json` deny | `<claudeHome>/settings.json` deny  |
| Gemini | —                                  | `~/.gemini/policies/skillops.toml` |

**Agent Settings & Safety** (Command Palette) inspects which agents are installed, their versions, and the native configuration files each one reads. From there you can also reduce approval prompts for one routine command (read-only Git, or a project test, lint, check, or build command), set a default model, and **Revert Last SkillOps Change**. Every write is atomic, stops if the file changed after review, and keeps a private backup; a revert only runs while the files still contain what SkillOps wrote. Changes apply to new agent sessions.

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
SkillOps → Codex → Safety Rules…
SkillOps → Codex → Sessions → New Session / Resume Session / Fork Session
SkillOps → Codex → Skills → Create Skill / Validate Skills
SkillOps → Codex → Show Memory
SkillOps → Codex → Show Run Insights
SkillOps → Claude → Safety Rules…
SkillOps → Claude → Sessions → New Session / Resume Session / Fork Session
SkillOps → Claude → Skills → Create Skill / Validate Skills
SkillOps → Claude → Show Memory
SkillOps → Claude → Show Run Insights
SkillOps → Gemini → Safety Rules…
SkillOps → Gemini → Skills → Create Skill / Validate Skills
SkillOps → Gemini → Show Run Insights
SkillOps → Copy Skills
Command Palette → SkillOps: Agent Settings & Safety
```

Check every entry from both the Activity Bar view and the Explorer right-click menu, which must match, and from the Command Palette. Also verify generated skill contents, validation results in the Problems panel, duplicate handling, Run Insights states and metrics, model and access choices with the command preview, session listing and terminal launch, fork labels, memory filters and preview, safety-rule review and apply in a disposable workspace, revert of the last SkillOps change, skill copy conflict policies, supported themes, resizing, and keyboard navigation.

Release
-------

SkillOps is published on the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops) with the extension identifier `spmisha134.skillops`.
Release preparation and clean-profile verification steps are maintained in the [development and release runbook](docs/development/RUNBOOK.md).

License
-------

Licensed under the [Apache License, Version 2.0](LICENSE).
