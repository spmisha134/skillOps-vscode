# Product Requirements

SkillOps for VS Code creates and validates repository-scoped skills for Codex, Claude Code, and Gemini CLI, displays local run insights for all three platforms, and starts, resumes, and forks Codex and Claude sessions.

## Menu

The Activity Bar view and the Explorer right-click **SkillOps** submenu show the same menu, defined once in `src/menu/skillOpsMenu.ts`:

```text
SkillOps
├── Codex   → Show Run Insights · Sessions (New, Resume, Fork) · Skills (Create, Validate)
├── Claude  → Show Run Insights · Sessions (New, Resume, Fork) · Skills (Create, Validate)
├── Gemini  → Show Run Insights · Skills (Create, Validate)
└── Copy Skills
```

Every entry is also a Command Palette command. The layout matches the IntelliJ plugin's `Tools → SkillOps` menu; Memory and Safety Rules are not yet available in VS Code.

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
