# Product Requirements

SkillOps for VS Code creates and validates repository-scoped skills for Codex, Claude Code, and Gemini CLI, displays local run insights for all three platforms, and starts, resumes, and forks Codex and Claude sessions.

## Menu

The Activity Bar view and the Explorer right-click **SkillOps** submenu show the same menu, defined once in `src/menu/skillOpsMenu.ts`:

```text
SkillOps
├── Codex   → Safety Rules… · Sessions (New, Resume, Fork) · Skills (Create, Validate) · Show Memory · Show Run Insights
├── Claude  → Safety Rules… · Sessions (New, Resume, Fork) · Skills (Create, Validate) · Show Memory · Show Run Insights
├── Gemini  → Safety Rules… · Skills (Create, Validate) · Show Run Insights
└── Copy Skills
```

Every entry is also a Command Palette command. The layout and order match the IntelliJ plugin's `Tools → SkillOps` menu. Agent Settings & Safety is a Command Palette command only, as it is a Find Action entry in IntelliJ.

## Skill creation

Create Skill is available for each platform from the menu and the Command Palette. Creation uses the selected workspace root even when invoked on a nested Explorer folder. In a multi-root workspace, the user selects the target workspace.

Names are trimmed, lowercased, whitespace-normalized to hyphens, stripped of characters outside `a-z`, `0-9`, and `-`, collapsed, and rejected if empty. Existing skill folders are never overwritten.

All platforms receive the product-standard `SKILL.md` and `references/instructions.md`, `references/validation.md`, and `references/examples.md`. `scripts/` and `assets/` are optional and selected by default. Codex also receives mandatory `agents/openai.yaml`.

Every created skill is validated immediately, and the result is shown with the creation message.

## Skill validation

Validate Skills lists the direct child folders of the platform's skills root (`.agents/skills/`, `.claude/skills/`, or `.gemini/skills/`). The user chooses one or more, with a select-all option; a skill containing the right-clicked resource is pre-selected. With no skills, SkillOps explains where they are expected and how to create one.

The rules and messages match the IntelliJ plugin: the skill is directly under the platform's skills root; `SKILL.md` exists, starts with YAML front matter, and has `name` and a non-blank `description`; `SKILL.md` above 1,200 characters is a warning; `references/instructions.md` is non-blank, `references/validation.md` contains checklist items, and `references/examples.md` has good and bad example sections; `SKILL.md` requires discovery of `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` variants; the folder name is normalized. `agents/openai.yaml` is required for Codex only and must contain `interface:`, `display_name:`, `short_description:`, and a `default_prompt:` that references `$<skill-name>`.

Results are shown as a summary (errors, then warnings, then a pass message) and in the Problems panel. Validation never writes.

## Sessions

New Session, Resume Session, and Fork Session are available for Codex and Claude. Each launch takes an optional model and an access level and shows the exact command before it runs.

- Models: Codex lists visible models from `<codex home>/models_cache.json` (a regular file of at most 5 MB, symbolic links ignored), falling back to `gpt-5-codex` and `gpt-5`; Claude offers `sonnet`, `opus`, `haiku`, and `opusplan`. Any model name can be typed; a blank model means no `--model`.
- Access: Codex offers saved settings, workspace-write with on-request approval, automatic review (`--approve-for-me`), read-only, and full access (dangerous). Claude offers saved settings, `manual`, `auto`, `acceptEdits`, `plan`, `dontAsk`, and `--dangerously-skip-permissions` (dangerous). For new sessions the first option uses the agent's own defaults.
- New Session opens a terminal in the workspace without scanning sessions.
- Resume Session lists the workspace's sessions, titled by the latest meaningful prompt, and runs the resume command in the session's recorded directory or the workspace root.
- Fork Session lists sessions from every project and forks the chosen one into the workspace (`codex fork --cd <workspace>`, `claude --resume <id> --fork-session`).

A Codex rollout's identity and project come from its own first `session_meta`; a fork's copied parent history never changes them. Forks are labelled "Fork of <parent>". Codex subagent sessions (`source.subagent`) are hidden with a warning. Claude sessions are resumed by their transcript file name; when the first recorded session ID differs, the session is labelled "Continued from <id>". Session IDs must be UUIDs before any command reaches a terminal. Prompts injected by the agent (`<turn_aborted>`, `<skill>`, `<codex_internal_context>`, image placeholders, system reminders, task notifications, shell echoes, interruption notices, compact summaries) are never used as titles.

Scan notices (sessions from other projects, hidden subagents, unreadable lines) appear above the list after each scan, fade after 8 seconds, and can be dismissed; a model or access change does not show them again. Per-line parse warnings are collapsed into one count. JSONL records are split on `\n` only, so U+2028 and U+2029 inside a string never break a record.

## Agent Memory Explorer

Show Memory is available for Codex and Claude and opens one read-only explorer, pre-filtered to that agent.

- Codex: `MEMORY.md` and `memory_summary.md` at most four levels under `<codexHome>/memories` (v1) and `<codexHome>/memories_v2` (v2). Identical content in both is shown once, labelled `v1 + v2 (identical content)`. A memory whose content names the current project's real path is associated with it as inferred; other Codex memories are global with an unknown project.
- Claude: Markdown files in `<claudeHome>/projects/<encoded project>/memory/`, plus an `autoMemoryDirectory` set in Claude's user, project, or local settings. The encoded name replaces every character outside `A-Z`, `a-z`, `0-9`, `_`, and `-` with `-`; a git worktree uses its main repository's key. `MEMORY.md` is a memory index; front matter supplies kind and modified date.
- Filters: text search over name, content, project, and source; agent; project (all, current, other, unknown); scope (all, project, global, unknown).
- Preview: up to six guidance excerpts grouped by heading, without code fences, link targets, emphasis, or storage metadata; matches for the search come first.
- Sources are read with no symbolic links (root or file), no escape from the recognized root, regular files only, at most 2 MiB, no NUL bytes, and valid UTF-8. Open Source opens only a discovered memory. Nothing is written.

## Safety Rules and Agent Settings

Safety Rules… is available for Codex, Claude, and Gemini. Rules: No Git Push, No Destructive Git (`git push --force`, `git reset --hard`, `git clean`, `git checkout --`, `git restore`), Custom Restriction (one literal command prefix, at most 240 characters, no shell operators, expansions, or wildcards), and, for Claude at project scope only, Protected Files, Protected Directories, and Sensitive Files. Paths must stay inside the project after resolving symbolic links.

| Agent  | Native entry                                            | Project target                | User target                           |
| ------ | ------------------------------------------------------- | ----------------------------- | ------------------------------------- |
| Codex  | `prefix_rule(pattern=[…], decision="forbidden")`        | `.codex/rules/skillops.rules` | `<codexHome>/rules/skillops.rules`    |
| Claude | `Bash(<prefix>:*)`, `Read/Edit/Write(./path)` in `deny` | `.claude/settings.local.json` | `<claudeHome>/settings.json`          |
| Gemini | `[[rule]]` with `decision = "deny"`, `priority = 900`   | not supported                 | `<geminiHome>/policies/skillops.toml` |

A review shows the rule, scope, paths or prefixes, coverage, activation, and on request the exact native entries before Apply Rule. Existing entries are not duplicated, and Claude settings keep every other key.

Agent Settings & Safety (Command Palette) lists Codex CLI, Claude Code, and Gemini CLI with availability (found on `PATH`, `--version` with a 3-second timeout, never through a shell), version, configuration categories (MCP, hooks, permissions/policies, instructions), detected restrictions, and native source files. Its actions: Reduce Approval Prompts Safely (read-only `git status|diff|log|show`, or a test, lint, check, build, verify, compile, typecheck, or format-check command of a recognized build tool; push, destructive Git, network tools, `rm`, `sudo`, operators, quoting, and wildcards are refused), Safety Rules… for the selected agent, Change Default Model (`model` in Codex TOML and Claude JSON, `model.name` for Gemini), Revert Last SkillOps Change, Refresh, and Open Source.

Every change is fingerprinted at review and refused if the file changed since, written atomically with a private backup and manifest in the extension's global storage, and rolled back if a later file in the same operation fails. Revert restores the last operation only while every file still has the bytes SkillOps wrote. Symbolic-link configuration files are never managed. Changes apply to new agent sessions.

## Run Insights

The Activity Bar sidebar is a static launcher organized by platform. It does not discover or parse
Codex sessions during activation or view resolution. Session I/O begins only after the user selects
**Show Run Insights**.

Run Insights scans recent JSONL files recursively under the configured Codex home. It continues past malformed lines, filters sessions with explicit project paths, detects explicit or user-authored skill use, groups sessions by skill or `No skill`, and retains timestamped history.

Claude Run Insights scans the configured Claude home, associates transcripts through `cwd`, deduplicates assistant calls by `message.id`, merges subagent activity, and reports input, output, cache-read, cache-creation, tool, and search metrics. Explicit `attributionSkill` metadata takes precedence over project-skill references.

Gemini Run Insights scans `tmp/<project>/chats/session-*.jsonl` under the configured Gemini home and uses `.project_root` for exact repository ownership. It deduplicates responses by record `id`, reports Gemini's recorded token categories and structured tool activity, and prefers `activate_skill` calls for skill attribution.

Each run shows headline token cards and a metrics table in which every row has a section, a name, a value, and an explanation, matching the IntelliJ plugin: cumulative session tokens (input, output, cached input, cache write, reasoning, tool), the latest context snapshot (Codex) or latest assistant call (Claude), provider-reported context capacity and the approximate capacity left, model, duration, turns, Codex plan, limit pool, 5-hour and weekly limit usage and reset times, credits, reached limits, spend control, searches, tool calls, and Claude server web searches and fetches. Rows appear only for values the provider recorded. The UI also shows output/input, cached/input, and reasoning/output percentages; the run's meaningful prompts in order; session-size, search, token, and rate-limit warnings; and contextual improvement suggestions.

"Updated" is the run's latest event timestamp, falling back to the file's modification time, shown in local time. The scan limit defaults to 250 files per provider. Transcripts are streamed line by line, at most four at a time, and only each run's derived insight is kept. A newer refresh or closing the panel cancels the scan in progress. Codex subagent sessions are hidden from Run Insights.

The webview supports loading, empty, warning, success, and error states, refresh, keyboard navigation, responsive layouts, VS Code themes, strict CSP, and escaped untrusted content. One editor panel is reused, refresh preserves valid skill and run selections, and stale asynchronous scan results are ignored.

## Privacy and scope

All processing remains local. The extension has no runtime network dependency, telemetry, account, cloud synchronization, upload, or hosted AI generation.

Memory Explorer and Agent Settings & Safety Rules are planned for later releases.
