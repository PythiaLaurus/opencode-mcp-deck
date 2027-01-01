# Changelog

## [2.4.0] - 2027-01-01

### Desktop

- Keep MCPs with the same name on different servers in their own groups. Multiple connections to the same server now share one layout. Editing an MCP still opens the configuration on the selected connection.
- Preserve group order, nested groups and undo when switching servers, dragging rows or reconnecting. Group sync now detects servers upgraded at the same address and recovers changes made while a peer was offline.
- Keep the last valid list visible while retrying temporary loading failures. Refresh command labels when you change the Desktop language.

### Both packages

- Use a persistent server identity for Desktop and Mobile groups and remote folder preferences. Local folder preferences keep their original paths. TUI name-based groups remain separate.
- Match the `/deck` panel background to the host's light or dark theme.
- Add `version: 2` to the read-only `organization` RPC for integrations that need server and group hierarchies, stable IDs and the same ordering as the panel. Subscribe to `organizationChanged` for updates. Requests without a version still use v1, and `groupsChanged` remains available.

### Upgrading

- Update each server using its existing package variant: `opencode-mcp-deck@latest` for Desktop or `opencode-mcp-deck@^0.0.1-no-gui` for remote-only installations. Servers can be upgraded one at a time.
- Deck migrates older assignments and folder overrides when it can identify the server. If a record cannot be matched, Deck leaves it untouched. You may need to reassign those MCPs in Desktop settings.

## [2.3.1] - 2026-12-31

### Desktop

- Preserve group assignments across all remote servers when recovering from a blank or reset local preferences file, clearing stale baselines for concurrent and offline peers instead of returning their MCPs to server groups.
- Retry transient `RPC is unavailable` (HTTP 400) responses during plugin reloads and idle directory wakeups across background preference reloads, native MCP configuration reloads and group sync without showing false error toasts, while still surfacing genuine validation errors immediately.

## [2.3.0] - 2026-12-31

### Desktop

- Wrap group MCP counts in rounded pill badges in the sidebar and Settings.
- Hide the Deck-owned internal `deck` MCP transport from native MCP groups in Settings while keeping user-defined servers named `deck` visible and editable.
- Harden multi-server group synchronization against empty-side overwrites, duplicate echoes and reconnection races, while keeping multi-step undo and drag controls responsive after failed mutations.
- Retry transient startup preference reads and isolate concurrent native MCP configuration reloads and saves.

### OpenCode Mobile

- Filter `/deck` search results live as you type and remove the misleading Done button from the search field.
- Prepare the embedded `/deck` transport at startup and recover cleanly from server eviction instead of returning HTTP 404 on refresh.
- Support multiple `/deck` panels in the same session without interrupting one another, refresh stale switches automatically and show visible automatic retry progress with backoff when host requests fail.
- Keep error banners clear of the search input and avoid redundant refresh controls during failures.

### Both packages

- Fix OpenCode 2.x TUI keymap registration when installing Deck keymap layers outside a reactive root, and add bounded backoff for reconnect retries.
- Keep OpenCode state consistently under `~/.local/state` on Windows, handle Windows drive roots and path casing in folder scopes, and retry transient Windows file-sharing errors during preference lock recovery and atomic writes.
- Strengthen native MCP configuration symlink boundaries, preset validation and concurrent preference store locking.

## [2.2.0] - 2026-12-28

### Desktop

- Group sync is now on by default for remote servers. To exclude a server, turn it off in **Home → Settings → MCP Deck → Group sync**. This choice survives restarts and reconnections. Upgrades preserve previous opt-outs when a successful sync was recorded. If you turned sync off before the first successful sync, check that server again after upgrading.
- Use the system hand pointer over group and MCP drag handles in the sidebar and Settings.
- Remove the external session picker and its preset mapping controls. Trusted integrations can read the current server’s groups and presets through a read-only window interface. Set `sessionPicker` to `false` to disable this interface. Native MCP Deck presets are unchanged.
- Reduce repeated work when listing large groups or processing bursts of server events. Ignore stale refresh results after changing targets.

### Both packages

- Add a read-only `organization` RPC for integrations. It returns ordered groups and presets for requested MCPs on one server. Folder requests can include remembered connection choices when persistence is enabled. Session requests omit those choices.
- Keep the current `/deck` panel usable when other sessions open. Verify each group switch change once and report partial progress if a change fails.
- Read saved preferences without waiting for a writer. Release inactive terminal state and stop background work when the TUI closes.

## [2.1.0] - 2026-12-27

### OpenCode Mobile

- Use only the embedded MCP App. Remove the separate stdio build and mobile-specific server, language, credential and switch-list options. Access follows the registered OpenCode service and its permissions.

- Select `/deck` from the command menu to open MCP Deck in clients that render MCP Apps. Both packages include the panel. It uses a local launcher, requires no model inference and leaves a tool record in the conversation.
- Search, fold groups and switch individual MCPs or entire groups. The panel follows Desktop names, ordering, nesting and remembered connection settings. Switches act on the current folder, including other sessions there. Host permissions still apply.
- On a registered OpenCode 2.6.7 service, a global installation enables MCP Apps for the server by default. Explicit opt-outs and environment overrides are preserved. If an open folder still has the old setting, `/deck` can refresh its services when idle. Finish active work and close terminals when safe before retrying.
- Android 0.9.15 includes an MCP Apps bridge. Testing covered the Android bridge and a sandboxed panel; physical-device behavior and iOS rendering remain unverified.

### Preferences and terminal

- Keep switches in the requested position and show connection errors separately. Reverse a failed choice directly. Recheck saved preferences after another client changes a connection.
- Keep preset preview read-only and exclude the embedded panel transport from Desktop and TUI connection changes.

- Remove the TUI item limit and separate TUI group choices from Desktop assignments. Keep all matching MCPs visible.
- Preserve long group and preset names, large collections and offline group edits without truncation.
- Revalidate session drafts and mobile panels on use. Unchanged reviews no longer expire after a minute. Check all pages of project history before a first-use refresh.

### Desktop

- Show connection status beside the switch. Retry a failed connection or disconnection from its row without changing the saved choice.
- Wrap long preset names beside their actions. Keep the search prompt visible in narrow panels and show the full folder path on hover.

- **Settings → MCP Deck → MCP Apps (Experimental)** controls all MCP Apps on each server, independently of the current session and group filter. If the host retires the experimental switch, Deck skips its setup and uses negotiated app support when available.
- In a compatible Desktop window, the optional session picker lets you review a selection or map a preset to a pending session draft. Confirm in the originating tab. Native connections and saved presets remain separate.
- Remove the **Group…** button, the **Saved group defaults** section and their pickers from Settings. Drag MCPs to change groups. **Edit** still opens native settings.
- Protect shared groups during upgrades by establishing a fresh sync baseline for server-specific assignments. Upgrade both ends before synchronizing.
- Desktop, Mobile and group sync now match MCPs only by server and name. Unassigned MCPs stay in their own server group. TUI assignments remain available in the TUI.
- The experimental mobile forms, composer shortcut, extra switch confirmation and server-wide reload button from development builds have been removed.

Use `opencode-mcp-deck@2.1.0` on the Desktop machine and `opencode-mcp-deck@0.0.1-no-gui.2.1.0` on remote-only servers. Existing `@latest` and `@^0.0.1-no-gui` installations keep their update channels.

## [2.0.1] - 2026-12-25

- Restore editing saved group defaults for MCPs absent from the current workspace. Server-specific assignments retain priority.
- Restore non-drag MCP assignment in Desktop Settings. The **Group…** button opens a searchable picker with keyboard support, creation and return to the server default.
- Align MCP rows and Edit buttons with the connection settings. Wrap long Windows and Unix paths and let users copy the complete path in the configuration dialog.
- Align the remembered-settings scope with the other connection settings. Wrap long MCP names, alerts and preset controls in narrow windows.
- Translate folder overrides, preference errors and configuration warnings in Desktop. Show the matching preset in Settings when the current session matches a saved preset.

The full package is `opencode-mcp-deck@2.0.1`. The remote-only build is `opencode-mcp-deck@0.0.1-no-gui.2.0.1`. Existing `@latest` and `@^0.0.1-no-gui` installations keep their update channels.

## [2.0.0] - 2026-12-25

### Installation (OpenCode 2.x)

Choose one variant of the same npm package per server. For automatic updates on OpenCode 2.6.7:

- **Desktop or standalone:** `opencode plugin add opencode-mcp-deck@latest` (full package).
- **Remote-only server:** `opencode plugin add "opencode-mcp-deck@^0.0.1-no-gui"` (TUI, server and RPCs; no local Desktop panel or settings).

Keep `^0.0.1-no-gui` unchanged. It follows the no-GUI variant across releases, including major versions. The npm version `0.0.1-no-gui.2.0.0` corresponds to MCP Deck **2.0.0**.

[OpenCode Desktop started preferring the active server's GUI in 2.6.6](https://github.com/anomalyco/opencode/pull/73713). [The restriction is still present in 2.6.7](https://github.com/anomalyco/opencode/issues/74678). With two full installations, activating the remote server hides the other servers from MCP Deck. Select a local project on Home to recover the full view, or switch the remote-only server to the no-GUI variant.

On OpenCode 2.6.7, run the desired install command to switch an existing global npm entry. For manual updates, install with `opencode plugin add opencode-mcp-deck` or `opencode plugin add opencode-mcp-deck@no-gui`. Run `opencode plugin update` on each server to update all outdated plugins while keeping the selected variant.

### Changes

- Remove unrelated sidebar modules, obsolete RPC exports, project-profile and snapshot utilities, and the old screenshot gallery and release automation. Both archives now ship only the MCP terminal, server and RPC bundles. Existing MCP Deck settings, groups, presets and TUI favorites remain in place.
- Clear stale server and search filters when returning Home or changing Home servers.
- Identify a remote-only Desktop view by server name and explain where to open the full inventory.
- Fix remote plugin startup by subscribing to group changes on listed servers only.
- Make Desktop parent switches cover the same subtree as their counts. Distinguish the native startup default from the current or default folder's live connection state.
- Add rename, move, nested drag targets, cross-server drop warnings and guarded undo for group edits. Report pending sync, failure reasons and the last confirmed sync time.

## [1.1.0] - 2026-12-24

- Add opt-in Desktop group sync across selected servers. Merge custom groups, per-server assignments, ordering and deletions on the local Desktop and resume when peers reconnect. Show the return-to-server hint only during MCP row drags.
- Keep empty custom groups, including groups from older assignments. Share MCP row ordering, server group ordering, and centered grips across Desktop settings and the side panel. Limit return-to-server drops to local gaps and a bottom target. Show which server stores the layout, and preserve other servers' legacy assignments on reset or deletion.

- Add Desktop native MCP configuration editing for existing OpenCode MCP server fields (enabled state, Code Mode, connection pool, protocol, and timeouts) directly in source JSON/JSONC files, preserving comments, formatting, and credentials.
- Apply native MCP configuration changes immediately and let OpenCode reload configuration automatically.
- Allow viewing and editing global native MCP configuration without an open session, while keeping project-level configuration scoped to the active session.
- Merge native MCP configuration editing into MCP groups: the settings page lists the servers exposed to the plugin, rows show status, full source paths, and Edit actions, and server-scoped custom groups override the default group named after the OpenCode server.
- Add nested MCP groups with hover-revealed **+** buttons on **MCP groups** and each group (including ancestor groups), collapsible group sections, hover drag handles for moving MCP rows between groups (replacing the row group selector without shifting content), subtler group grip handles for reordering sibling groups in Settings and the side panel, confirmed deletion of custom groups (top-level deletion returns the subtree to server defaults; nested deletion merges MCPs and subgroups into the parent), and settings search plus a server filter that defaults to the active session's server with a **current** marker.
- Identify server default groups by the server's unique key instead of its display name (so duplicate server names remain distinct and a custom group may share a server's name without merging), mark server groups with a rounded **Server** badge, hide empty server groups, keep server groups undeletable, enforce case-sensitive sibling-name uniqueness (case-distinct groups such as Core and core coexist) including custom groups nested under server groups, restrict server-scoped custom groups to their server's MCPs, let outermost-area drops return MCPs to their server groups, and keep group ordering and confirmed nested deletion consistent for server-scoped custom groups. Fix live Desktop drag-and-drop by registering unique drop zones on every settings and panel render so Rune retains them through drag frames.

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
