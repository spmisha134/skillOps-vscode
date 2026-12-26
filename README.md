# SkillOps for VS Code

[![Build Status](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml/badge.svg)](https://github.com/spmisha134/skillOps-vscode/actions/workflows/ci.yml?query=branch%3Amaster)
[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/spmisha134.skillops?label=VS%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)

SkillOps brings repository skills, local session history, run metrics, saved memories, and native agent settings into Visual Studio Code. It works with Codex, Claude Code, and Gemini CLI, and offers the same features as [SkillOps for IntelliJ IDEA](https://plugins.jetbrains.com/plugin/32994-skillops).

![Codex Run Insights showing token breakdown, efficiency signals, and the metrics table](media/run-insights.png)

## What you can do

- **Write better skills, faster.** Generate a complete skill for Codex, Claude Code, or Gemini CLI in the folder each agent reads, then validate any skill against the same rules the IntelliJ plugin uses.
- **Pick up where you left off.** Find a past Codex or Claude conversation by what you asked, and resume it in a terminal with its context intact. Or fork it into this workspace to try a different approach.
- **See what a run cost.** Token usage, cache hits, the latest context size, Codex rate limits and credits, turns, tools, and the prompts you sent, each explained in plain words.
- **Understand what the agent remembers.** Browse the notes Codex and Claude saved for future sessions, and find where an unexpected suggestion comes from.
- **Stay in control of risky actions.** Stop an agent from pushing, rewriting Git history, running a command you name, or editing protected files, in the agent's own configuration.
- **Reuse skills across agents.** Convert a skill from one agent's format to another's without rewriting it.

## Local operation and network access

Skill generation, validation, copying, Run Insights, the Memory Explorer, and configuration editing work only with local files. SkillOps needs no account, API key, or remote service, and sends no telemetry. It does not upload project files, prompts, session logs, credentials, token usage, or workspace details. New, Resume, and Fork launch your installed Codex or Claude CLI in a VS Code terminal; that CLI's own sign-in and network requirements apply.

## Install

SkillOps supports Visual Studio Code 1.96 and newer. Open **Extensions**, search for **SkillOps**, and install **SkillOps** by spmisha134. [SkillOps on the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=spmisha134.skillops)

```bash
code --install-extension spmisha134.skillops
```

To try a local build, run **Extensions: Install from VSIX...** from the Command Palette, pick `skillops-<version>.vsix`, then run **Developer: Reload Window**.

## Find a command

You can open SkillOps in three ways.

**From the Activity Bar:** click the **SkillOps** icon. The view lists every action, grouped by agent, with **Sessions** and **Skills** as submenus.

![SkillOps Activity Bar view with Codex, Claude, and Gemini groups, the Sessions and Skills submenus, Show Memory, Show Run Insights, and Copy Skills](media/menus.png)

**From the Explorer:** right-click a folder or file and choose **SkillOps**. This keeps SkillOps next to your files and shows the same entries as the Activity Bar view. If you right-click inside a skill, **Skills → Validate Skills** pre-selects it.

**From the Command Palette:** press Cmd+Shift+P (Ctrl+Shift+P on Windows and Linux) and type `SkillOps`. Commands are grouped as `SkillOps: Codex`, `SkillOps: Claude`, `SkillOps: Gemini`, and `SkillOps`.

| Action                                     | Codex | Claude | Gemini |
| ------------------------------------------ | :---: | :----: | :----: |
| **Safety Rules…**                          |   ✓   |   ✓    |   ✓    |
| **Sessions → New, Resume, Fork Session**   |   ✓   |   ✓    |        |
| **Skills → Create Skill, Validate Skills** |   ✓   |   ✓    |   ✓    |
| **Show Memory**                            |   ✓   |   ✓    |        |
| **Show Run Insights**                      |   ✓   |   ✓    |   ✓    |

**Copy Skills** is directly under **SkillOps**. **Agent Settings & Safety**, the shared configuration overview, is in the Command Palette only, as it is a Find Action entry in IntelliJ.

In a multi-root workspace, SkillOps uses the folder you right-clicked, or asks which workspace folder to use.

## Create, validate, and copy skills

1. Open **SkillOps → _agent_ → Skills → Create Skill**. Enter a **Skill name** and a **Description** that says when the skill should be used. Keep **Create scripts folder** and **Create assets folder** checked if the skill needs them.
2. Choose **Create _agent_ Skill**. SkillOps writes the skill to `.agents/skills/` for Codex, `.claude/skills/` for Claude Code, or `.gemini/skills/` for Gemini CLI, and validates it straight away. An existing skill folder is never overwritten.
3. Review the generated `SKILL.md` and its references, and fill in the details of your workflow.

A Codex skill looks like this. Claude and Gemini skills have the same files, without `agents/openai.yaml`.

```text
.agents/skills/<skill-name>/
  SKILL.md                    focused entry point with name and description
  references/instructions.md  step-by-step instructions
  references/validation.md    checklist for checking the result
  references/examples.md      good and bad examples
  scripts/                    optional helper scripts
  assets/                     optional templates and files
  agents/openai.yaml          Codex display name, description, and default prompt
```

To recheck skills you already have, open **SkillOps → _agent_ → Skills → Validate Skills**. Choose the skills to check, or tick the box at the top to select them all. Each skill is checked for:

- its location directly under the agent's skills folder, and a normalized folder name;
- `SKILL.md` with YAML front matter, a `name`, and a non-blank `description`, kept under 1,200 characters;
- `references/instructions.md`, a checklist in `references/validation.md`, and good and bad examples in `references/examples.md`;
- discovery of the project's `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` instructions;
- for Codex only, `agents/openai.yaml` with a display name, a short description, and a default prompt that names the skill.

Results appear in a summary and in the **Problems** panel, next to the file to fix. Validation never changes a file.

To reuse a skill with another agent, open **SkillOps → Copy Skills**. Choose **Copy from** and **Copy to**, filter and select the skills, and choose what happens **When a target skill already exists**: **Ask**, **Replace**, **Rename**, or **Skip**. SkillOps:

- rewrites the front matter and skill-folder references for the target agent, and leaves your own text untouched;
- adds `agents/openai.yaml` when copying to Codex, and drops it otherwise;
- keeps `references/`, `scripts/`, and `assets/`, including executable permissions;
- refuses invalid skills and symbolic links before writing, and writes each skill through a temporary folder, so a failed copy never leaves half a skill behind.

A summary lists each skill as copied, replaced, renamed, skipped, or failed. Copying is deterministic: no model or network call is involved.

## Start, resume, and fork sessions

Open **SkillOps → Codex → Sessions** or **SkillOps → Claude → Sessions**. Each action opens a VS Code terminal for the selected CLI.

![Resume Codex Session with Model and Access choices, search, and session cards with Resume and Copy ID](media/resume.png)

### New Session starts a fresh conversation

Use **New Session** when starting a separate task, such as reviewing a module for the first time. It opens straight away, without scanning your existing sessions.

1. Choose a suggested model, or type any model name. **No model override** lets the CLI use your configured model.
2. Choose an access level. **Use Codex defaults** or **Use Claude defaults** keeps the CLI's own settings. For an initial review, Codex offers **Inspect only; do not edit project** and Claude offers **Plan and inspect; do not edit project**.
3. Each access option shows the exact command it will run. Pick one to open the terminal in the workspace root.

### Resume Session continues an existing conversation

Use **Resume Session** to pick up a task you already started in this workspace. For example, search for `login` to find yesterday's login investigation and continue with the context already in that conversation.

1. Search by task, skill, session ID, or directory. Each card shows the latest prompt you wrote as its task, the short session ID, the model, the time, the skills used (or **No skill**), Codex token usage, and the working directory.
2. Choose a **Model** and an **Access** level. **Continue with saved settings** keeps what the session used last time, and the text under **Access** explains what the selected level allows. The command on each card updates as you change them.
3. Choose **Resume** to open a terminal in the session's recorded directory, or in the workspace root if that directory no longer exists. Use **Copy ID** if you need the identifier elsewhere.

Claude also offers three **Shortcuts**: **Continue Most Recent** for the latest session in the folder, **Open Claude Session Picker** to choose from the CLI, and **Resume Named Session** when you know the name. The model and access choices apply to these too.

### Fork Session starts a separate conversation with existing context

Use **Fork Session** to try a second approach, or to bring a previous investigation into another project. Open the project where you want to work; Fork lists sessions from every project, so you can find the related one and continue from its context in a separate conversation here.

Check the session's directory to confirm which conversation supplies the context, and the target project in the header to confirm where the terminal will open. Choose **Fork**. The agent creates a new session; the original is left unchanged, and you can still resume it on its own.

### What you see in the session list

- A forked Codex session is labelled **Fork of** its parent, and is listed in and resumed from its own project, under its own ID.
- A Claude transcript that starts with another session's messages is labelled **Continued from** that session.
- Codex subagent sessions are hidden; open their parent session instead.
- Titles use the latest prompt you wrote, without text the agent adds on its own, such as skill injections, interruption notices, reminders, and image placeholders.
- Session IDs are checked before any command reaches a terminal, and session files are only ever read.
- Sessions from other projects are counted in a short notice above the list. It fades after a few seconds, or close it with ×.

### Model and access choices

Codex suggests models from its local model cache (`~/.codex/models_cache.json`), with built-in fallbacks. Claude suggests its aliases (`sonnet`, `opus`, `haiku`, `opusplan`) and models seen in your sessions. You can always type another model name. Choosing a model here only changes this launch; **Change Default Model** in Agent Settings & Safety changes the agent's configuration for future sessions.

| Codex access                                      | Claude access                                  |
| ------------------------------------------------- | ---------------------------------------------- |
| Continue with saved settings (Resume and Fork)    | Continue with saved settings (Resume and Fork) |
| Edit project; ask for extra access                | Ask before edits and commands                  |
| Edit project; review extra access automatically   | Review edits and commands automatically        |
| Inspect only; do not edit project                 | Allow project file edits automatically         |
| Unrestricted access; no confirmations (dangerous) | Plan and inspect; do not edit project          |
|                                                   | Block anything requiring approval              |
|                                                   | Skip all permission checks (dangerous)         |

Read the access description and the command before launching.

## Review run insights

Open **SkillOps → _agent_ → Show Run Insights**. Choose a **Skill** (or **No skill** for sessions that didn't use one) and a **Session**, then review the selected run:

- **Session** shows the full session ID with **Copy ID**, and for Codex and Claude, **Resume session** with the exact `resume` command.
- **Token breakdown** shows total, input, output, cached, cache-write, and reasoning tokens, the latest context, and, for Codex, rate-limit use.
- **Efficiency signals** show the output/input ratio, the share of cached input, the share of reasoning output, and searches.
- **All metrics** lists every value in one table, with a **What it means** column that explains it.
- **Prompts** lists what you asked, in order, without text the agent added.
- **Observations** flags large sessions and heavy repository searching, with suggestions.

What each agent provides:

- **Codex** shows cumulative usage, the latest context and the capacity left, and the 5-hour and weekly rate-limit windows with reset times, plan, and credits when recorded.
- **Claude** shows input, output, cache reads, and cache creation, the latest assistant call, and tool and search activity. Repeated assistant calls are counted once, and subagent transcripts are included.
- **Gemini** shows its recorded token categories, tool and search activity, and explicit `activate_skill` calls, matched to projects through `.project_root`.

"Updated" is the time of the run's latest recorded event, in local time. Run Insights scans the 250 most recent session files per agent by default; **Refresh** or closing the panel cancels a scan in progress.

## Browse saved memories

Open **SkillOps → Codex → Show Memory** or **SkillOps → Claude → Show Memory** to see guidance the agent saved for future sessions. If Claude keeps suggesting an old test command, search for that command here to see whether a saved note mentions it, and where the note came from.

1. Search by name, content, project, or source. The explorer starts with the agent you chose; switch to **All agents** to search both.
2. Narrow the list with the project filter (**Current project**, **Other projects**, **Unknown project**) and the scope filter (**Project**, **Global**, **Unknown**). Codex memories appear with **Global** scope, and Claude's project memories with **Project** scope.
3. Select a row to read its guidance, grouped by heading, without code blocks or storage details. Choose **Open Source** to inspect the full file in the editor, and **Refresh** to pick up changes made on disk.

SkillOps reads Codex memories from `~/.codex/memories` and `memories_v2`, and Claude memories from `~/.claude/projects/<project>/memory/`, including a custom `autoMemoryDirectory` from Claude's settings. Memories in a git worktree are matched to the main repository. The explorer is read-only: it never changes a memory, and it skips symbolic links, binary files, files over 2 MiB, and files that are not valid UTF-8.

## Review agent settings and safety rules

### Safety Rules sets restrictions in the selected agent

Open **SkillOps**, choose **Codex**, **Claude**, or **Gemini**, then select **Safety Rules…**. Use it to restrict an action you want to handle yourself. For example, choose **No Git Push** if you want the agent to work locally and leave publishing commits to you. In Claude, **Protected Files** can restrict edits to a project file such as `release/checklist.md` through its file tools.

| Rule                                              | What it covers                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **No Git Push**                                   | Matching `git push` commands.                                                                                         |
| **No Destructive Git**                            | `git push --force`, `git reset --hard`, `git clean`, `git checkout --`, and `git restore`.                            |
| **Custom Restriction**                            | One literal command prefix you supply, such as `npm publish`. Shell operators, expansions, and wildcards are refused. |
| **Protected Files** and **Protected Directories** | Edit and write operations on chosen project paths through Claude's file tools.                                        |
| **Sensitive Files**                               | Read, edit, and write operations on chosen project files through Claude's file tools.                                 |

1. Choose a rule, then a scope. **Current project** writes project configuration and **User settings** writes user-level configuration. Gemini rules use user scope. Claude's path rules use project scope; pick the files or folders, which must be inside the project.
2. Review the rule. The review shows the **Scope**, any paths or command prefixes, the **Coverage** (which actions the rule matches), and the **Activation** (when it takes effect). **Show Native Details** adds the destination file and the exact entries.
3. Choose **Apply Rule** to write the reviewed change. Codex and Gemini load it in the next session; Claude reloads its permission settings automatically.

| Agent  | Current project                          | User settings                        |
| ------ | ---------------------------------------- | ------------------------------------ |
| Codex  | `.codex/rules/skillops.rules`            | `~/.codex/rules/skillops.rules`      |
| Claude | `.claude/settings.local.json`, deny list | `~/.claude/settings.json`, deny list |
| Gemini | —                                        | `~/.gemini/policies/skillops.toml`   |

Codex command rules cover matching commands that request execution outside its sandbox. Claude command rules cover its Bash tool. Claude path rules cover its file tools; shell commands and MCP tools can still access those paths. Gemini command rules cover its shell tool in supported policy modes, with administrator rules taking precedence.

### Agent Settings & Safety shows shared configuration

Run **SkillOps: Agent Settings & Safety** from the Command Palette. The overview lists Codex CLI, Claude Code, and Gemini CLI with their status, version, detected configuration (MCP servers, hooks, permissions or policies, instructions), and whether restriction rules are present. Select an agent to see the configuration files it reads, and choose **Open Source** to open one.

- **Reduce Approval Prompts Safely** allows one command you routinely approve, such as `git status` or `npm test`, for the agents you choose. Only read-only Git commands and project test, lint, check, and build commands qualify; push, destructive Git, network tools, `rm`, `sudo`, shell operators, and wildcards are refused.
- **Safety Rules…** opens the rule flow above for the selected agent.
- **Change Default Model** sets the model each chosen agent uses for new sessions, in its own configuration file.
- **Revert Last SkillOps Change** restores the files from the last change SkillOps made.

SkillOps shows the exact change and asks for confirmation before writing. It writes each file in one step, keeps a private backup, and stops if the file changed after your review. A revert runs only while the files still contain what SkillOps wrote. Changes apply to new agent sessions; SkillOps never alters a running session.

## Settings

Search the VS Code Settings for **SkillOps** to change:

| Setting                                | Default     | What it does                                                   |
| -------------------------------------- | ----------- | -------------------------------------------------------------- |
| `skillops.insights.codexHome`          | `~/.codex`  | Codex home for sessions, memories, the model cache, and rules. |
| `skillops.insights.claudeHome`         | `~/.claude` | Claude home for transcripts, memories, and settings.           |
| `skillops.insights.geminiHome`         | `~/.gemini` | Gemini home for chats and policies.                            |
| `skillops.insights.maxSessionsToScan`  | `250`       | Most recent session files scanned per agent.                   |
| `skillops.insights.autoRefreshEnabled` | `false`     | Refresh an open Run Insights view automatically.               |
| `skillops.insights.enableSuggestions`  | `true`      | Show improvement suggestions with run observations.            |

When the Codex or Claude home is left at its default, configuration changes follow `CODEX_HOME` and `CLAUDE_CONFIG_DIR`, as the CLIs do.

## Build and test locally

Use Node.js 20 or newer and npm.

```bash
npm ci
npm run check     # format, lint, typecheck, tests, and bundle
npm run package   # creates skillops-<version>.vsix
```

To develop interactively, open this repository in VS Code 1.96 or newer, run `npm run bundle`, and start the **Run SkillOps Extension** launch configuration. Try changes in a disposable workspace.

Before a release, install the packaged VSIX in a clean VS Code profile. Check every entry in the Activity Bar view and the Explorer right-click menu (they must match) and in the Command Palette, including a session terminal launch, a memory preview, and a safety rule review and revert in a disposable workspace. The full checklist and release steps are in the [development and release runbook](docs/development/RUNBOOK.md).

For contributions, see the [contribution guide](CONTRIBUTING.md), [agent guide](AGENTS.md), [product requirements](docs/product/PRODUCT_REQUIREMENTS.md), and [architecture](docs/architecture/ARCHITECTURE.md).

## Feedback and license

When reporting a problem, include your VS Code and SkillOps versions, operating system, steps to reproduce, and the expected and actual behavior. [GitHub Issues](https://github.com/spmisha134/skillOps-vscode/issues)

Licensed under the [Apache License, Version 2.0](LICENSE).
