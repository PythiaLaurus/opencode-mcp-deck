# Host integration

## Desktop

OpenCode Desktop 2.6+ loads the Rune/Psychoscript GUI from `gui/plugin.toml`. The window entry `gui/init.js` registers the session panel, settings, dialogs and commands. The app entry `gui/app.js` coordinates group sync. Use the published API, native controls and the existing `server-write` capability. Keep the historical server plugin ID `opencode-mcp-deck.todo-server` for compatibility.

A multi-server Desktop needs a trusted local GUI that can enumerate every listed server, plus the MCP Deck server and RPC entries on each peer. A server-scoped remote GUI can only list its own server. When both packages supply the same GUI ID, Desktop can choose the active server's copy. Verify the actual GUI owner and inventory after switching Home servers. Preserve the global inventory requirement in `features.md` when choosing the deployment layout.

| Operation | Target and boundary |
| --- | --- |
| Global inventory | Enumerate `Servers.List()` and load `/api/config` and `/api/mcp` independently for every server. Use explicit server keys. Keep a failed server visible and allow retry. Refresh on server changes. |
| Native editing | Open the row's server and source, even for duplicate names. Preview and save through `opencode-mcp-deck.native-config`. Validate identity, precedence and original contents before writing. Preserve JSONC formatting, comments, credentials, headers, environment variables and unrelated definitions. |
| Session controls | Resolve the routed server, session and directory. Send targeted requests and ignore stale completions. Disallow writes without permission. Keep errors and pending operations isolated by target. |
| Preferences | Use `opencode-mcp-deck.preferences` and the server's private store, lock and reducer. Keep folder overrides scoped to the server and directory. Respect legacy group assignments. |
| Sync | Use targeted RPCs and change events. The local GUI store holds peer selection, acknowledgement times and reconciliation baselines. Check the remote snapshot under the write lock. |

A native switch or selector commits immediately. Debounce timeout input and commit on Enter or focus loss. Reject stale edits rather than writing to another source. Never collect credentials to connect to a peer or transfer a remote plugin's code into a local execution context.

## Packaging

Generate remote installations with `scripts/create-peer.mjs` from the matching full package. A peer must expose the same server, RPC and TUI entry points, omit the GUI directory and export, and leave existing installations untouched. A standalone Desktop still requires a full local installation.

Use the `./server`, `./rpc`, `./tui` and `./gui-experimental` exports for the full package. Retain the OpenCode 1.x (from 1.19.5) and 2.x terminal adapters. Check optional host capabilities at their API boundaries. Keep shared preference and MCP logic independent of UI rendering. See `verification.md` for packaged and live checks.
