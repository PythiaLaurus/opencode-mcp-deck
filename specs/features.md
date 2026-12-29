# Features and scope

## Desktop presentation

Use the same native settings list and row components for scope, persistence and clearing remembered choices. Keep like headings, descriptions, badges and actions consistent in size, weight, contrast, alignment and spacing. Preserve long paths, localized notices and actions in narrow windows. Allow copying the complete configuration path without any inserted line breaks. Check both the Home and in-session layouts in every shipped locale.

## Desktop settings

- **Global inventory.** Home → Settings → MCP Deck opens with all connected OpenCode servers in one list. Selecting a different Home server or closing the last session must preserve that inventory. No session or project is required. Each MCP appears once per server and gives its source server and configuration path when available.
- **Filtering.** Entering Home or changing its active server clears group search and selects “All servers”. Health updates preserve explicit filters. Entering a session from Home clears search and defaults to that session's server. Show the complete selected server label on hover, including the current-session annotation. “All servers” restores the Home inventory. Filtering never changes the owner of a row. Search matches name, server, source and group. Group counts reflect matching MCPs including descendants.
- **Group management.** Show counts beside names. Keep the group heading free of storage-location notices. Drag MCPs to change groups. Keep **Edit** as the only button on each MCP row in Settings. See `groups.md` for creation, nesting, renaming, deletion, collapse, undo and optional synchronization.
- **Native configuration.** Show the source path, Edit action and startup-disabled badge when applicable. The badge means the native definition sets `disabled: true`. Settings omits live connection labels. Read-only and failed sources retain their reason. Editing covers existing definitions only; see `host.md`. When the target MCP server's own definition changed externally, offer an inline **Reload latest** action inside the editor.
- **Connection settings.** Support remembering state, clearing remembered choices and choosing all folders or the current folder. Home offers all folders only. A folder override takes precedence and cannot leak to another folder or server. Bound the scope control so it cannot cover the folder path. Keep the full name in the menu and the complete path in the description and tooltip.
- **MCP Apps (Experimental).** Show the [MCP Apps server control](mobile.md#server-setting-and-first-use) separately from folder preferences. List every server Desktop exposes, regardless of the active session, Home selection or MCP group filters. Show a single switch on supported servers, disabled without write access. Keep unavailable servers visible without a switch. Do not offer a server-wide reload.
- **Presets.** Save, preview, apply, update, rename and delete named sets of connection states in Settings. Wrap long preset names to the left of the actions, including Preview in the preset browser. Keep the original name for search, storage and actions. Show the name of a matching preset in Settings when session states are loaded and stable. Applying a confirmed preview changes live connections. Remember the result only when persistence is enabled. Deleting a preset leaves live connections alone. Reload reads changes saved by other clients.

## Desktop session panel

- Keep the name and optional title together. Show connection status immediately before the switch. Vertically center the status and both icons on the switch, including on hover. For a failed connection or disconnection, show a red information icon, the red failure label and a red retry icon in that order. Show “Click to retry” on hover without delay. Retry only the failed operation for that server, without changing the switch or its saved preference. Recheck the target and current choice first.

- On Desktop and Mobile, show the last requested position. Connecting and failed connections stay on, with a separate status. A failed disconnect stays off with a disconnect error. Successful connections and deliberate disconnections need no status label. Reversing a failed request updates the choice even if the host already reports the requested state. Retain failed choices for restoration when persistence is enabled.
- Recheck folder preferences before enforcing a remembered disconnect after a status event. Preset preview and preview retries only read state. Exclude the embedded transport from ordinary Desktop switches, restoration and presets only when this Location owns it.

- Show only the routed server and folder's MCPs. The search placeholder includes the folder name with spaces around it in Chinese. In a narrow panel, shorten only the folder name with an ellipsis so the localized prompt remains visible. Show the full folder path on hover. Keep refresh, quick presets access, settings and transient undo in the header. Omit Desktop favorite controls and special favorite buckets.
- Provide individual and subtree switches, pending state, connection errors, details and retry for failed bulk operations. Search and collapse affect visibility only. A parent switch acts on each member exactly once, including hidden descendants.
- Hide groups with no members in this folder; retain populated ancestors. Preserve empty custom groups in Settings. Display a short notice in place of a group that loses its last member. A search that hides a populated group must not trigger this notice.
- Support English and Simplified Chinese with an English fallback. Hover controls must not move names, counts or undo when they appear or disappear.

## Terminal

In the 2.x TUI, check ownership in the current Location before including a service named `deck` in ordinary MCP operations. Preserve user-defined services with that name.

Support the OpenCode 1.x and 2.x TUI entry points. Keep keyboard navigation, search, individual and group connection actions, favorites, groups, presets and remembered connection settings. Desktop changes must preserve terminal favorites and existing user preferences. Show every matching MCP without an item limit or expansion control. Ignore old display limits and keep server-specific Desktop paths out of TUI group choices. Keep the optional corner font independent of MCP management.

## Optional Desktop organization contract

Expose a strictly data-only, read-only window contract for MCP Deck’s already-loaded group hierarchy and saved presets. MCP Deck does not render external UI components, dialogs or settings rows for other runtimes. Keep native session controls, Settings, group sync, presets, mobile and terminal behavior unchanged. See [optional organization metadata](runtime-targets.md) for contract semantics and limits.
