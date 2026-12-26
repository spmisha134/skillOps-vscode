# Changelog

## [Unreleased]

## [1.1.0] - 2026-12-26

### Added

- Agent Memory Explorer (**Show Memory** under Codex and Claude): read-only search, filters, preview, and Open Source for Codex v1/v2 and Claude project memories, including `autoMemoryDirectory` and git worktrees.
- **Safety Rules…** under Codex, Claude, and Gemini: No Git Push, No Destructive Git, Custom Restriction, and Claude Protected Files, Protected Directories, and Sensitive Files, with a review of the exact native change.
- **Agent Settings & Safety** (Command Palette): agent availability, versions, native sources, Reduce Approval Prompts Safely, Change Default Model, and Revert Last SkillOps Change.
- Atomic configuration writes with review-time fingerprints, private backups, rollback, and revert.

### Changed

- The SkillOps menu follows the IntelliJ order: Safety Rules…, Sessions, Skills, Show Memory, Show Run Insights.
- Resume and Fork scan notices fade after a few seconds and can be dismissed; unreadable transcript lines are summarized in one line.

### Fixed

- Transcript lines containing U+2028 or U+2029 were split into two malformed lines and reported as "malformed JSON". JSONL is now split on newlines only.

## [0.4.0] - 2026-12-26

### Added

- Validate Skills for Codex, Claude, and Gemini, with a skill picker (select all, right-clicked skill pre-selected), a result summary, and Problems-panel diagnostics. Rules and messages match the IntelliJ plugin; `agents/openai.yaml` is checked for Codex only.
- Validation of every skill right after Create.
- New Session for Codex and Claude, without a session scan.
- Fork Session for Codex and Claude, forking a session from any project into the workspace.
- Model and access choices with an exact command preview for New, Resume, and Fork; Codex models come from the local model cache.
- Run Insights metrics table with explanations: cumulative and latest-context tokens, cache writes, context capacity, model, duration, turns, Codex rate-limit windows, plan, and credits.
- Prompt history per run in Run Insights.
- "Fork of …" and "Continued from …" labels on sessions and runs.
- A shared menu definition (`src/menu/skillOpsMenu.ts`) for the Activity Bar view and Explorer menu, enforced by a contract test, plus menu-registration rules in `AGENTS.md`.

### Changed

- The SkillOps menu now follows the IntelliJ layout: Show Run Insights, Sessions, and Skills under each provider.
- Session titles use the latest meaningful prompt and leave out text the agent injects.
- Run Insights "Updated" uses the latest event time, in local time.
- The default scan limit is now 250.
- Session and Run Insights parsing streams transcripts with bounded concurrency, and a scan in progress can be cancelled.
- "Resume Named Session" runs `claude --resume <name>`.

### Fixed

- A forked Codex session was matched to its parent's project through the copied history; it now belongs to its own project and resumes by its own ID.
- Claude sessions resumed by a copied session ID instead of the transcript's own ID.
- Codex subagent sessions appeared in session lists and Run Insights and needed their parent to open.
- Session IDs that are not UUIDs are refused before reaching a terminal.
- `CLAUDE.md` was packaged into the VSIX.

## [0.3.0] - 2026-08-07

### Added

- Resume Session for Codex and Claude: workspace-scoped session listing with task summary, invoked skills, last-modified time, working directory, short session ID, Codex token totals, search, session-ID copy, and terminal launch of `codex resume` or `claude --resume`.
- Claude resume quick actions for `claude --continue`, the interactive `claude --resume` picker, and named sessions via `claude -n`.
- Copy Skills: deterministic local conversion of skills between Codex, Claude, and Gemini with front-matter and generated skill-root rewriting, Codex `agents/openai.yaml` handling, preserved support folders and executable bits, source validation, ask/replace/rename/skip conflict policies, staged atomic writes, and a per-skill result summary.

## [0.2.0] - 2026-07-28

### Added

- Local Claude Code Run Insights with assistant-call deduplication, merged subagent activity, cache-read and cache-creation metrics, and explicit skill attribution.
- Local Gemini CLI Run Insights with exact `.project_root` matching, response deduplication, thought and tool tokens, structured activity, and `activate_skill` attribution.
- Configurable Claude and Gemini home directories and platform-specific Run Insights actions.

### Changed

- Reorganized the extension into top-level commands, skills, insights, system, and webviews domains with explicit container lifecycle composition.
- Split Run Insights hosting into a typed protocol, registration descriptor, provider, view-model mapper, and co-located browser app.
- Rebuilt the Run Insights browser UI as a Lit custom element with declarative, escaped templates and lifecycle cleanup.
- Redesigned Run Insights with native VS Code surfaces, overview statistics, responsive metric cards, skeleton loading, and clearer warning, empty, and error states.
- Restored the SkillOps light/dark icons for commands, the Run Insights panel and header, plus a Marketplace-compatible PNG.
- Standardized visible product branding on the `SkillOps` casing across extension contributions and webviews.
- Replaced mutable candidate traversal and sequential write counters with immutable object-graph and promise-reduction pipelines.

## [0.1.0] - 2026-07-24

### Added

- Native VS Code commands and Explorer actions for Codex, Claude Code, and Gemini CLI skill creation.
- Product templates, name normalization, safe duplicate handling, and optional support folders.
- Local Codex Run Insights webview with skill grouping, `No skill` history, token and efficiency metrics, warnings, refresh, strict CSP, and theme support.
- Multi-root workspace selection, configurable Codex home, tests, bundling, packaging, and CI.
- Feature-oriented extension architecture with independently bundled Run Insights HTML, CSS, and browser code.
- Centralized product constants, discriminated generation operations, and a tested filesystem execution boundary.

### Removed

- Legacy Gradle implementation and the removed validation feature.
