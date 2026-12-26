# SkillOps 0.4.0

The first step in bringing the VS Code extension up to the IntelliJ plugin (1.1.0). Skills,
sessions, and Run Insights now work the same way in both. Memory Explorer and Agent Settings &
Safety Rules follow in later releases.

## Menu

- One SkillOps menu, shared by the Activity Bar view and the Explorer right-click menu, with the
  IntelliJ layout: under Codex and Claude, **Show Run Insights**, **Sessions** (New, Resume, Fork),
  and **Skills** (Create, Validate); under Gemini, **Show Run Insights** and **Skills**; then
  **Copy Skills**.
- A contract test keeps both menus identical.

## Skills

- **Validate Skills** for Codex, Claude, and Gemini. Choose skills from a list, with select all;
  a right-clicked skill is pre-selected. Results appear in a summary and in the Problems panel.
- The rules match the IntelliJ plugin, and each provider is checked against its own folder.
  `agents/openai.yaml` is required for Codex skills only.
- Every new skill is validated right after Create.

## Sessions

- **New Session** for Codex and Claude starts straight away, without scanning existing sessions.
- **Fork Session** forks a session from any project into the current workspace.
- New, Resume, and Fork take a model (from Codex's local model cache or Claude's aliases, or
  typed) and an access level, and show the exact command before it runs.
- Forked Codex sessions are listed in their own project, labelled "Fork of …", and resumed by
  their own ID.
- Claude transcripts are resumed by their file ID. One that starts with another session's messages
  is labelled "Continued from …".
- Codex subagent sessions are hidden; open their parent session instead.
- Titles use the latest prompt you wrote, without text the agent adds itself: skill injections,
  interruption notices, internal context, image placeholders, reminders, task notifications, and
  shell echoes.
- Session IDs are checked before any command reaches a terminal.
- "Resume Named Session" now runs `claude --resume <name>`. Before, it ran `claude -n <name>`,
  which starts a new session instead of resuming one.

## Run Insights

- A metrics table explains every value: cumulative session tokens; the latest context (Codex) or
  latest assistant call (Claude); context capacity left; model, duration, and turns; Codex 5-hour
  and weekly limits with reset times, plan, and credits; and activity.
- Cache-write tokens and the latest context size appear in the headline cards.
- Each run lists its prompts in order.
- "Updated" is the run's latest event time, shown in local time.
- The default scan limit is now 250 session files per provider.
- Transcripts are streamed and parsed a few at a time, and a refresh or closing the panel cancels
  the scan in progress.

## Notes

- The Explorer menu screenshot (`media/skillops-menu.png`) shows the old menu and needs retaking.
