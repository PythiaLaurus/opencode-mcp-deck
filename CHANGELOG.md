# Changelog

## [1.0.1] - 2026-12-22

- Update the package README with user-facing documentation.

## [1.0.0] - 2026-12-22

- Initial standalone MCP-only release for OpenCode 1.x/2.x TUI and OpenCode 2.6+ Desktop (Rune).
- Add the native Desktop MCP Deck side panel with all matching servers, per-server and per-group connection switches, favorites, search, and immediate saved preferences.
- Manage shared MCP groups and named MCP presets with preview, apply, save, rename, update, and delete actions; applying a preset immediately changes the current connection states.
- Remember MCP connection states globally or per folder with automatic reconnect/disconnect, retry-safe startup recovery, folder overrides, and one-step clearing.
- Add English and Simplified Chinese Desktop translations with English fallback and CJK-aware typography and spacing.
- Refine Desktop settings layout, scope controls, inline validation, dialogs, and sidebar spacing.
- Fix Desktop plugin loading on OpenCode 2.6.7 by subscribing only to the active server's MCP status events.
