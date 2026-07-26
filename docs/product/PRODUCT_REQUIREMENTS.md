# Product Requirements

SkillOps for VS Code creates repository-scoped skills for Codex, Claude Code, and Gemini CLI and displays local Codex run insights.

## Skill creation

The extension exposes four Command Palette commands and equivalent Explorer actions. Creation uses the selected workspace root even when invoked on a nested Explorer folder. In a multi-root workspace, the user selects the target workspace.

Names are trimmed, lowercased, whitespace-normalized to hyphens, stripped of characters outside `a-z`, `0-9`, and `-`, collapsed, and rejected if empty. Existing skill folders are never overwritten.

All platforms receive the product-standard `SKILL.md` and `references/instructions.md`, `references/validation.md`, and `references/examples.md`. `scripts/` and `assets/` are optional and selected by default. Codex also receives mandatory `agents/openai.yaml`.

## Run Insights

The Activity Bar sidebar is a static launcher organized by platform. It does not discover or parse
Codex sessions during activation or view resolution. Session I/O begins only after the user selects
**Show Run Insights**.

Run Insights scans recent JSONL files recursively under the configured Codex home. It continues past malformed lines, filters sessions with explicit project paths, detects explicit or user-authored skill use, groups sessions by skill or `No skill`, and retains timestamped history.

The UI displays input, output, total, cached, reasoning, and rate-limit data when present; output/input, cached/input, and reasoning/output percentages; search activity; session-size, search, token, and rate-limit warnings; and contextual improvement suggestions.

The webview supports loading, empty, warning, success, and error states, refresh, keyboard navigation, responsive layouts, VS Code themes, strict CSP, and escaped untrusted content. One editor panel is reused, refresh preserves valid skill and run selections, and stale asynchronous scan results are ignored.

## Privacy and scope

All processing remains local. The extension has no runtime network dependency, telemetry, account, cloud synchronization, upload, or hosted AI generation.

Skill validation and Claude/Gemini analytics are explicitly out of scope.
