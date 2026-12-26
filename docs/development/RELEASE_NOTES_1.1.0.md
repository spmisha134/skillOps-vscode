# SkillOps 1.1.0

The VS Code extension now matches the IntelliJ plugin (1.1.0). This release adds the Agent Memory
Explorer and Safety Rules, Agent Settings & Safety, and the IntelliJ menu order. With skills,
sessions, and Run Insights from 0.4.0, the two plugins offer the same features.

## Menu

- Same order as the IntelliJ `Tools → SkillOps` menu. Under Codex and Claude: **Safety Rules…**,
  **Sessions** (New, Resume, Fork), **Skills** (Create, Validate), **Show Memory**, and
  **Show Run Insights**. Under Gemini: **Safety Rules…**, **Skills**, and **Show Run Insights**.
  Then **Copy Skills**.
- **Agent Settings & Safety** is a Command Palette command only, as it is a Find Action entry in
  IntelliJ.

## Agent Memory Explorer

- **Show Memory** under Codex and Claude opens a read-only explorer of the guidance each agent
  saved for future sessions: Codex `memories` (v1) and `memories_v2` (v2) stores, and Claude
  project memory folders including a configured `autoMemoryDirectory`.
- Search, and filter by agent, project (current, other, unknown), and scope. The preview shows
  the saved guidance without code blocks or storage metadata, and **Open Source** opens the file.
- Memories in git worktrees are matched to their main repository. Identical Codex v1 and v2
  memories are shown once.
- Nothing is written. Symbolic links, binary files, files over 2 MiB, and invalid UTF-8 are
  refused.

## Safety Rules

- **Safety Rules…** for Codex, Claude, and Gemini: **No Git Push**, **No Destructive Git**,
  **Custom Restriction** (one exact command prefix), and in Claude, **Protected Files**,
  **Protected Directories**, and **Sensitive Files** for paths inside the project.
- A review shows the rule, scope, coverage, and activation, and on request the exact native
  entries, before **Apply Rule**.
- Rules are written to each agent's own configuration: Codex `.codex/rules/skillops.rules`,
  Claude `permissions.deny`, Gemini `~/.gemini/policies/skillops.toml`.

## Agent Settings & Safety

- Shows whether Codex CLI, Claude Code, and Gemini CLI are installed, their versions, the native
  configuration files each reads, and whether restriction rules are present.
- **Reduce Approval Prompts Safely** allows one routine command (read-only Git, or a project
  test, lint, check, or build command). Push, destructive Git, network tools, shell operators,
  and wildcards are refused.
- **Change Default Model** sets the static default model in each agent's settings.
- **Revert Last SkillOps Change** restores the previous files.
- Every change is checked against the file as it was at review, written atomically, and backed up
  privately. A revert runs only while the files still contain what SkillOps wrote.

## Sessions

- Fixed false "malformed JSON" warnings for Codex and Claude transcripts that contain the
  Unicode line separators U+2028 or U+2029. The record was split in two; it is now read whole.
- Resume and Fork scan notices fade after a few seconds, can be dismissed, and stay hidden when
  you change the model or access level. Unreadable transcript lines, usually from a session that
  was still being written, are summarized in one line.

## Notes

- New screenshots: the SkillOps menu (`media/menus.png`), Resume Session (`media/resume.png`), and Run Insights (`media/run-insights.png`). The README uses them.
- There was no separate 0.5.0 release; Memory Explorer and Safety Rules ship together in 1.1.0.
