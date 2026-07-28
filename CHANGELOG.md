# Changelog

## [Unreleased]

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
