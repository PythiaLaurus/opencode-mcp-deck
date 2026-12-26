# Features and scope

## Desktop presentation

Use the same native settings list and row components for scope, persistence and clearing remembered choices. Keep like headings, descriptions, badges and actions consistent in size, weight, contrast, alignment and spacing. Preserve long paths, localized notices and actions in narrow windows. Allow copying the complete configuration path without any inserted line breaks. Check both the Home and in-session layouts in every shipped locale.

## Narrow Web and Desktop windows

Show a one-tap MCP Deck button above the narrow session composer when the host supports composer pills. Open the same management controls directly for the matching routed session and folder, without submitting text. Keep the MCP Deck drawer in the session's More menu when the host loads Rune plugins. Use larger targets, unscaled search, wrapping names and bounded nesting only for `mobile` placement and the composer menu. Keep the desktop `side` panel compact at every width, including 320 points and below, even if the window reports a narrow layout. Keep the original 34 × 24 switch slots, hover-only grips, 12-point names, 28-point nesting and 0.9 search scale. In narrow Settings stack the filter and service actions, expose drag grips and keep group actions reachable without hover. Preserve target routing, permission checks and full membership when filtering. Wider windows retain the existing layout.

## Desktop settings

- **Global inventory.** Home → Settings → MCP Deck opens with all connected OpenCode servers in one list. Selecting a different Home server or closing the last session must preserve that inventory. No session or project is required. Each MCP appears once per server and gives its source server and configuration path when available.
- **Filtering.** Entering Home or changing its active server clears group search and selects “All servers”. Health updates preserve explicit filters. Entering a session from Home clears search and defaults to that session's server. Show the complete selected server label on hover, including the current-session annotation. “All servers” restores the Home inventory. Filtering never changes the owner of a row. Search matches name, server, source and group. Group counts reflect matching MCPs including descendants.
- **Group management.** Show counts beside names. Keep the group heading free of storage-location notices. Users can drag an MCP or choose **Group…** beside **Edit** and search with the keyboard. **Saved group defaults** lets users edit name-based assignments even when an MCP is absent. See `groups.md` for creation, nesting, renaming, deletion, collapse, undo and optional synchronization.
- **Native configuration.** Show the source path, Edit action and startup-disabled badge when applicable. The badge means the native definition sets `disabled: true`. Settings omits live connection labels. Read-only and failed sources retain their reason. Editing covers existing definitions only; see `host.md`.
- **Connection settings.** Support remembering state, clearing remembered choices and choosing all folders or the current folder. Home offers all folders only. A folder override takes precedence and cannot leak to another folder or server. Bound the scope control so it cannot cover the folder path. Keep the full name in the menu and the complete path in the description and tooltip.
- **Presets.** Save, preview, apply, update, rename and delete named sets of connection states in Settings. Show the name of a matching preset in Settings when session states are loaded and stable. Applying a confirmed preview changes live connections. Remember the result only when persistence is enabled. Deleting a preset leaves live connections alone. Reload reads changes saved by other clients.

## Desktop session panel

- Show only the routed server and folder's MCPs. The search placeholder includes the folder name with spaces around it in Chinese. Keep refresh, settings and transient undo in the header. Keep presets in Settings and omit Desktop favorite controls and special favorite buckets.
- Provide individual and subtree switches, pending state, connection errors, details and retry for failed bulk operations. Search and collapse affect visibility only. A parent switch acts on each member exactly once, including hidden descendants.
- Hide groups with no members in this folder; retain populated ancestors. Preserve empty custom groups in Settings. Display a short notice in place of a group that loses its last member. A search that hides a populated group must not trigger this notice.
- Support English and Simplified Chinese with an English fallback. Hover controls must not move names, counts or undo when they appear or disappear.

## Terminal

Support the OpenCode 1.x and 2.x TUI entry points. Keep keyboard navigation, search, individual and group connection actions, favorites, groups, presets and remembered connection settings. Desktop changes must preserve terminal favorites and existing user preferences. Keep the optional corner font independent of MCP management.

## Optional Desktop context (proposal)

Use a separate target-bound view for external runtimes. Keep native session controls, Settings presets and terminal behavior unchanged. See [optional runtime targets](runtime-targets.md) for staged selections, confirmation and fallback.
