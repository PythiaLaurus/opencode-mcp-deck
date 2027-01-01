# Host integration

## Desktop

OpenCode Desktop 2.6+ loads the Rune/Psychoscript GUI from `gui/plugin.toml`. The window entry `gui/init.js` registers the session panel, settings, dialogs and commands. The app entry `gui/app.js` coordinates group sync. Use the published API, native controls and the existing `server-write` capability. Keep the historical server plugin ID `opencode-mcp-deck.todo-server` for compatibility.

Use the local GUI as the multi-server coordinator whenever Desktop loads it. Verify the GUI owner and inventory after switching Home servers.

| Operation | Target and boundary |
| --- | --- |
| Global inventory | Enumerate `Servers.List()` and load `/api/config` and `/api/mcp` independently for every server. Use explicit server keys. Keep a failed server visible and allow retry. Refresh on server changes. |
| Native editing | Open the row's server and source, even for duplicate names. Preview and save through `opencode-mcp-deck.native-config`. Restrict editable targets to resolved allowed OpenCode configuration locations without crossing scope boundaries via symlinks. Validate identity, precedence and target server definition before atomic replacement; recompute the JSONC patch when only unrelated parts of the file changed, and reject if the target MCP definition changed. Preserve JSONC formatting, comments, credentials, headers, environment variables and unrelated definitions. |
| Session controls | Resolve the routed server, session and directory. Send targeted requests and ignore stale completions. Disallow writes without permission. Keep errors and pending operations isolated by target. |
| Preferences | Use `opencode-mcp-deck.preferences` and the server's private store, lock and reducer. Keep folder overrides scoped to the server and directory. Preserve TUI name-only assignments separately from Desktop and Mobile grouping. |
| Sync | Use targeted RPCs and change events. Both GUI halves must subscribe only to listed keys. A wildcard subscription throws during remote startup, before panel or settings registration. Disconnect removed keys and avoid duplicate listeners on health updates. The local GUI store holds peer selection, acknowledgement times and reconciliation baselines. Check the remote snapshot under the write lock. |

A native switch or selector commits immediately. Debounce timeout input and commit on Enter or focus loss. Reject stale edits rather than writing to another source. Never collect credentials to connect to a peer or transfer a remote plugin's code into a local execution context.

## Packaging

Publish one npm package name with two dist-tags from the same build. `latest` points to `X.Y.Z`, `no-gui` to `0.0.1-no-gui.X.Y.Z`. Reserve the entire `0.0.1` base permanently: a stable `0.0.1` would match the no-GUI update range. Keep `X.Y.Z` as the displayed product version and Git release. Install one variant per server through OpenCode. The default `opencode-mcp-deck` includes the Desktop GUI. The optional `opencode-mcp-deck@no-gui` omits the GUI directory and export to keep the local GUI active on remote-only deployments. Preserve identical TUI, server and RPC code, plugin IDs and storage. For automatic updates use `@latest` and `@^0.0.1-no-gui`; the bare name and `@no-gui` allow user-initiated updates. Preserve the configured specifier during updates. Never infer roles from platform, directory or environment, mutate installations after install or require special trust settings.

### Desktop compatibility

- Desktop [2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/desktop/apps/desktop/src/plugin_host/runtime/sidecar.rs) discovers native package GUIs on the local server only.
- In 2.6.6 and 2.6.7, [Desktop selects the active server's GUI on ID collision](https://github.com/anomalyco/opencode/pull/73713) before calling plugin setup. Both app and window halves of a remote GUI receive an [origin-filtered inventory](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/apps/desktop/src/plugin_host/services/session_peer.rs). Neither the manifest nor the public API lets a plugin select the winner. Track [#74678](https://github.com/anomalyco/opencode/issues/74678).
- The global inventory in `features.md` is required with the full package locally and the no-GUI package on remote-only peers. A restricted view is a compatibility fallback. If Desktop lists just one nonlocal server, name that server, explain how to reach the local view and preserve its MCPs. Never combine data across trust boundaries, infer hidden server identities or suggest that a scoped list includes all servers. Re-evaluate from the actual inventory on change, without version checks.

Build exactly three runtime files: `dist/tui.js`, `dist/server.js` and `dist/rpc.js`. Export only the terminal plugin and the registered MCP RPC definitions (defaults, preferences and native configuration). Limit configuration and state access to MCP Deck and the documented [MCP Apps setup and activity checks](mobile.md#server-setting-and-first-use). Leave other plugins' data and fonts untouched.

Use the `./server`, `./rpc`, `./tui` and `./gui-experimental` exports for the full package. Retain the OpenCode 1.x (from 1.19.5) and 2.x terminal adapters. Check optional host capabilities at their API boundaries. Keep shared preference and MCP logic independent of UI rendering. See `verification.md` for packaged and live checks.

## Optional window contracts

Use the Rune window's Contracts service to register `${ctx.id}.mcp-organization-v1` (currently `opencode-mcp-deck.mcp-organization-v1`) when `sessionPicker` is not `false`. The contract is strictly synchronous and data-only (`sources` and `read`). It reads only MCP Deck’s already-loaded preferences for the current authorized server in that window, without switching servers, issuing RPC calls, starting timers or rendering external UI.

The window handle scopes discovery; `Contracts.Summary()` and `Contracts.Use()` do not authenticate callers. Only trusted window-local plugins may participate, and no authentication claim is made. Because the contract is strictly read-only, read access does not require `Server.CanWrite()` write permission. No app-level contribution, RPC, additional capability, package export or server routing change is required. Older or restricted hosts without the Contracts service still mount all native surfaces.

### Read recovery

Desktop retries transient inventory, preference, native configuration and idempotent identity migration failures after 120, 240, 480 and 960 ms. Validate the response before replacing a loaded snapshot. Confirm an unexpectedly empty session inventory once. Keep a generation per selected target and request, recheck the active selection before retries and ignore stale completions. A write with side effects must never use this retry loop.

Group sync retries a fresh read and conditional merge after 300, 600, 1200 and 2400 ms for transient errors and revision conflicts. Keep one scheduled retry per peer. Resume ordinary polling after exhaustion. Preserve authentication and unsupported-method errors until explicit refresh or reconnection. Diagnostics contain only operation, retry count, duration, status, result class and aggregate counts.
