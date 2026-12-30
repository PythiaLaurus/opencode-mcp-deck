# OpenCode MCP Deck

OpenCode MCP Deck is an MCP management plugin for OpenCode TUI, Desktop and Mobile. It provides a focused place to review, organize, connect, disconnect, and save the state of your MCP servers.

Existing MCP Deck preferences, group assignments, presets, and remembered MCP states are retained across updates.

See the [changelog](CHANGELOG.md) for release notes.

## Features

- Search MCP servers and groups from the sidebar or Desktop side panel.
- Connect or disconnect individual MCP servers and whole groups with native switches and in-place progress feedback.
- In the TUI, bookmark frequently used MCP servers to keep favorites first.
- Organize servers into shared MCP groups, including nested groups created from the section or any group with its hover **+** button, collapsible group sections, and hover drag handles for moving MCPs between groups, with assignments retained for servers that are not present in the current workspace.
- Save shared MCP presets, preview their changes, and apply them to the current connection states.
- Remember MCP server states globally or per folder, with automatic reconnection and disconnection on future sessions.
- Clear remembered states without changing the current connections.
- Use the Desktop settings page for MCP groups with per-MCP configuration, organized connection settings, presets, MCP Apps, and version information.
- Review and edit each MCP server's native OpenCode fields from its MCP group row while preserving JSON/JSONC comments and unrelated settings.
- English and Simplified Chinese Desktop translations, with English fallback for other interface languages.

## Installation

### OpenCode Mobile

1. Install either MCP Deck variant globally on the registered OpenCode service your phone connects to. On first activation, Deck enables **MCP Apps** by default for all apps on that server. An explicit `experimental.mcp_apps: false` or `OPENCODE_FLAGS` override is preserved.
2. In an idle [OpenCode Mobile](https://opencode.ai/mobile) session, select **/deck** from the command menu.

To turn access off or back on, use **Settings → MCP Deck → MCP Apps (Experimental)** on Desktop. On OpenCode 2.6.7 you can also set `experimental.mcp_apps` in the server configuration. On first use, Deck automatically refreshes the current folder’s services if they still have the old setting. This works with existing sessions and can reconnect MCPs in that folder. If the folder is busy, wait for pending work to finish, close any open terminals when safe and select **/deck** again. If the panel still cannot open, check project overrides and `OPENCODE_FLAGS`.

Both variants include the [MCP App](specs/mobile.md). It opens locally without inference and leaves a tool record in chat. Search or fold groups and tap a switch to change a service or group for all sessions in this folder. OpenCode may request permission. A registered service discovers live MCPs, including those supplied by plugins. The panel follows the Desktop sidebar’s setting for remembering connections. Switches show your last choice. If a connection fails, turn it off to cancel future attempts. The client must render MCP Apps; Android 0.9.15 includes a bridge, and iOS rendering is unconfirmed.

### OpenCode 1.x TUI

Install for the current project:

```sh
opencode plugin opencode-mcp-deck
```

Install globally for all projects:

```sh
opencode plugin --global opencode-mcp-deck
```

If the built-in MCP sidebar section also appears, disable duplication in `tui.json`:

```json
{
  "$schema": "https://opencode.ai/tui.json",
  "plugin": ["opencode-mcp-deck"],
  "plugin_enabled": {
    "internal:sidebar-mcp": false
  }
}
```

Use `.opencode/tui.json` for a project installation or `~/.config/opencode/tui.json` for a global installation.

### OpenCode 2.x TUI and Desktop

Choose **one variant per OpenCode server**. Both come from the same npm package and share the TUI, server plugin, RPCs and preferences. The following commands enable automatic updates on OpenCode 2.6.7.

**Full package** — run this on the computer running Desktop, including standalone installations. Also choose this if the machine sometimes runs its own Desktop.

```sh
opencode plugin add opencode-mcp-deck@latest
```

**No-GUI variant** — run this on each remote-only server to keep one Desktop in control of all connected servers. A Desktop running directly on that machine will have no local MCP Deck panel or settings page.

```sh
opencode plugin add "opencode-mcp-deck@^0.0.1-no-gui"
```

For example, if Windows runs Desktop and connects to WSL and Ubuntu, install the full package on Windows and the no-GUI variant inside WSL and on Ubuntu.

Keep `^0.0.1-no-gui` unchanged. It selects the no-GUI updates, including future major releases. In `opencode plugin list`, `0.0.1-no-gui.2.3.0` means MCP Deck **2.3.0**. The prefix is reserved for this variant.

OpenCode adds the package to the global configuration. If you manage `~/.config/opencode/opencode.json` or `opencode.jsonc` directly, add the chosen package specifier to the existing `plugins` array. Desktop 2.6.0 or newer loads the full package's GUI from this configuration. Approve its `server-write` capability when prompted.

### Multiple servers in one Desktop

**Settings → MCP Deck → MCP Apps (Experimental)** lists every server Desktop shares with the plugin. The active session and the MCP group filter do not narrow this list. A server that no longer exposes the experimental setting has no switch. Deck skips automatic configuration there. If the host still negotiates MCP Apps, `/deck` can open without the flag. If a server is missing, compare the list with **Settings → Servers** and check which package is installed on each server.

**Since OpenCode Desktop 2.6.6 (confirmed through 2.6.7)**, [Desktop prefers the active server's GUI when plugin IDs match](https://github.com/anomalyco/opencode/issues/74678). With the full package on both servers, switching to the remote server limits MCP Deck to that server. Other MCPs are still configured. To see them again, select a local project on Home and reopen **Settings → MCP Deck**. The no-GUI package keeps the local GUI in control across server switches.

**Switching:** on OpenCode 2.6.7, run the desired install command on that server. For npm entries in the global `plugins` array, OpenCode replaces the existing selection by package name. Keep just one entry.

Check `opencode plugin list` on each server and enable the local plugin in **Settings → Extensions → Plugins**. On Home, **Settings → MCP Deck → All servers** should list the connected servers.

### Manual updates on OpenCode 2.6.7

[OpenCode automatically follows an explicit `@latest` or a version range](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/util/src/npm.ts#L128-L138). If you prefer to initiate updates yourself, choose one of these commands instead:

```sh
# Full package
opencode plugin add opencode-mcp-deck

# No-GUI variant
opencode plugin add opencode-mcp-deck@no-gui
```

Run `opencode plugin update` on each server to update **all outdated plugins** there. To update only MCP Deck, pass its configured specifier, for example `opencode plugin update opencode-mcp-deck@no-gui`. OpenCode keeps the selected variant.

### TUI corner font (optional)

The TUI uses rounded multiline selections when Nerd Font mode is active. Install the bundled fallback font on the computer displaying the terminal, even when OpenCode runs over SSH:

```sh
npx --yes --package=opencode-mcp-deck opencode-mcp-deck-font
```

Fully quit and reopen the terminal after installing. Keep your existing Nerd Font selected; the extra font supplies only the rounded corner glyphs. To remove it:

```sh
npx --yes --package=opencode-mcp-deck opencode-mcp-deck-font --uninstall
```

If you prefer not to install the font, set `behavior.cornerFont` to `false` in the optional MCP Deck settings file.

## Using MCP Deck

### Desktop

Open **Open MCP Deck** from the command palette or the **+** menu in the session side panel.

- The panel header has refresh, presets and settings controls. Use **Presets** in the panel header or open Settings to preview, manage and apply presets; when the session's current connections match a saved preset, the **Presets** button tooltip and Settings show its name.
- Search filters the visible MCP servers and groups while keeping the full server list available for connection actions.
- Each switch shows your last choice. A pending or failed connection stays on, and a failed disconnect stays off. The status appears beside the switch. Select the red information icon to see the full error, or the red retry icon to try again without changing your choice.
- Group headings show the server count and a group-wide connection switch. Group switches act on all servers in the group, including servers hidden by a search filter.
- MCP presets list the planned connection changes before you confirm **Apply**. Applying a preset changes the current connection states immediately; if **Remember MCP states** is enabled, the preset also updates the remembered states for the selected scope.
- **MCP Deck settings** opens the Desktop settings page. It is also available from OpenCode Settings → MCP Deck.
- **MCP groups** lists the MCPs visible to the current Desktop plugin. Drag rows to arrange MCPs within a group or across groups. See **MCP groups and native configuration** below for storage, filtering, and deletion behavior.

### Optional organization metadata

In a compatible OpenCode Desktop window, the full package registers a read-only, data-only window contract (`opencode-mcp-deck.mcp-organization-v1`) so another trusted plugin in the same window can read MCP Deck’s already-loaded group hierarchy and saved presets for the current authorized server. MCP Deck does not render external pickers, dialogs or settings rows, and never modifies external sessions or native connections through this contract.

- Only the already-loaded current server (the routed session server, or the current Home server when no session is active) is exposed. Because the contract is strictly read-only, it does not require host write permission.
- Group assignments include only server-qualified entries for that exact server, with readable nested paths and no internal server keys. Presets preserve their saved order and include both enabled and disabled members.
- No configuration paths, server addresses, credentials, session IDs or native connection states are exposed, and no extra RPC requests or background timers are created.

Both packages also provide a read-only `organization` RPC. Integrations can request ordered groups and presets for selected MCPs on one server. Folder requests can include remembered choices when connection persistence is on. Session requests omit those choices.

Set the plugin option `sessionPicker` to `false` to disable both interfaces. See [Optional organization metadata](specs/runtime-targets.md) for details.

### Remembered MCP states

In **Connection settings**, enable **Remember MCP states** to save each server's on/off choice. Servers remembered as on reconnect automatically; servers remembered as off are disconnected automatically. **Clear remembered states** removes saved remembered choices without changing current connections.

The **Remembered settings scope** selector controls remembered connection settings only:

- **All folders** applies to every folder unless that folder has its own saved remembered settings.
- **This folder — \<folder\>** applies only to the current folder and overrides All folders.

From the home screen, the scope selector is limited to **All folders**. Open MCP Deck settings from a session's side panel and choose **This folder** in the dropdown to edit that folder's override.

MCP groups and MCP presets are shared across all folders and are not limited to the selected remembered-settings scope.

### MCP groups and native configuration

**Home → Settings → MCP Deck** opens with all servers available to the plugin. Session settings initially select the session server. Choose **All servers** to clear the server filter. Returning Home or changing the Home server clears search and restores the available list. See **Multiple servers in one Desktop** for remote views.

- **Server** badges identify automatic groups by server key, even when display names match. These groups hide while their whole subtree is empty. They can be reordered but cannot be deleted.
- Use **+** to create a custom group or subgroup. Custom groups stay when emptied. Names are case-sensitive among siblings: `Core` and `core` can coexist, and a custom group may share a server's display name. `/` separates path segments.
- In Settings or the side panel, hover to reveal a grip. Drag an MCP onto a custom group's heading or the space just above it to join that group. A highlighted heading identifies the destination. On an MCP row, the upper half inserts above and the lower half inserts below. A line shows the exact position. The gap and heading edges place the MCP before the first visible row when expanded. To return an MCP to its server group, use the labeled strip at the bottom or drop directly on that server's heading or rows. A server group and its children accept only that server's MCPs.
- In Settings, hover a custom group to rename or delete it. In either view, drag a group grip onto the middle of another heading to nest it, or onto the top edge to place it before that group. To put a subgroup before the first MCP, drop on the lower edge of the expanded heading or the top quarter of its first MCP. Drop a custom group on the rest of that row or on any later MCP to nest it in that row’s group, directly below the MCP. If the row is filtered out or unavailable, the subgroup appears with the other children. The gap above a heading places the dragged group before it, and the bottom strip moves it to the end. Keep a subtree within shared groups or within one server. Server roots can only be reordered.
- In the side panel, **Undo** appears beside the MCP title for 10 seconds after a group edit, drag or confirmed deletion (fading over the last 0.4 seconds unless reduced motion is enabled), and a new change starts a fresh 10-second window. In Settings, **Undo** remains available across a multi-step stack (up to 32 recent edits) without expiring after 10 seconds. Switching sessions or reloading the plugin clears the transient side-panel button, and a conflicting change cancels undo. Other preferences are preserved.
- The panel count and switch include all descendants, even collapsed and search-hidden members. Both views share ordering and collapse state within the same plugin instance. The side panel names the folder in the search field (hover for its full path) and lists only groups with matching MCPs in that folder, including their ancestors. When a group loses its last MCP, a short notice takes the place of its heading. The Undo button stays in place. Empty groups remain available in Settings. Settings also shows native configuration sources and **Edit** actions.
- Confirming deletion of a nested group moves its MCPs and child groups up one level. Deleting a top-level group removes its subtree and returns its MCPs to their own servers.

### Automatic group sync

Home reads and edits the combined layout on Desktop's local server, including when a remote project is selected. Presets and connection preferences stay on the selected server. Session panels use the session server's layout.

Group sync is on by default for each remote server. To exclude a server, turn it off in **Home → Settings → MCP Deck → Group sync**. Desktop remembers that choice across restarts and reconnections. Install and enable MCP Deck on the local and remote servers. Use one Desktop as the coordinator.

- Desktop shares custom group paths (including empty groups), sibling order and deletions. Each server exchanges only its own server groups, MCP assignments and row order with Desktop. A `browse` on one server can belong to a different group from a `browse` on another. Connection settings, credentials, presets and native configuration stay on their original servers.
- On the first sync, Desktop combines paths from both sides. Explicit Desktop assignments take precedence over conflicting remote ones. After that it compares both layouts with the last confirmed version. Independent edits merge. When both sides change the same assignment or ordering, Desktop takes priority. Deletions propagate, including changes made while a peer was disconnected.
- The local Desktop plugin coordinates sync over existing OpenCode connections. When only a remote session plugin is active, changes stay on that server until the local plugin runs again. Selecting a local project on **Home** resumes sync. **Pending sync** includes a reason when available. **Last synced** records the last confirmed update or reconnection. Each peer keeps up to 256 recent shared path edits to follow renames and moves. Undo of a remote deletion also relies on that server's in-memory history; apply it promptly, before restarting or making more edits. Turning off a server pauses updates and keeps the last layout on both machines.

### Connection labels

**Off by default in config** means the native MCP entry sets `disabled: true`. Settings shows configuration only. Check the side panel for the current folder's live connection state. A manual connection or a remembered preference can override the startup default.

### Editing native configuration

- Only existing MCP server entries are edited. Adding, replacing, and deleting servers is not part of this editor.
- Only the changed native fields are written to the server's highest-precedence source entry in that file. JSONC comments, formatting, credentials, environment variables, headers, and other servers are preserved.
- Changes apply immediately: each switch or selector change writes that field, and timeout edits apply after a short pause, on Enter, or when leaving the field. MCP Deck verifies that the target server definition in that source file has not changed before writing (tolerating unrelated edits elsewhere in the file), and offers an inline **Reload latest** action if a conflict occurs.
- A source configuration file may be shared with other folders or projects. Edits apply wherever that file is loaded.
- Native configuration fields belong to OpenCode. MCP Deck connection states and remembered settings are managed separately in **Connection settings**.

### TUI

Open the MCP Deck sidebar and use the MCP section to filter, connect, disconnect, and favorite servers. In MCP settings you can manage groups, remembered states, and presets.

- Press `Ctrl+Shift+F` to focus the MCP Deck sidebar, then use arrow keys or `j`/`k` to navigate.
- Press `Ctrl+,` to open MCP Deck settings directly.
- When the MCP filter has focus, typing edits the query and `Escape` returns to sidebar navigation.

TUI settings can be changed from the MCP Deck settings pages. MCP server states saved with **Remember MCP states** are applied when a session starts.

## Configuration

MCP Deck reads optional configured defaults from two JSON files:

1. `~/.config/.opencode-mcp-deck/settings.json` for user-wide defaults.
2. `.opencode/mcp-deck.json` in the current workspace for project defaults.

Project settings override user settings. The plugin entry in `opencode.json`/`tui.json` can also pass an options object as the second tuple item. Saved preferences from MCP Deck's own settings pages override configured defaults for the selected scope.

MCP-related configuration can define:

```json
{
  "behavior": {
    "persistMcp": true
  },
  "mcp": {
    "docs": "enabled",
    "metrics": "disabled"
  },
  "mcpPresets": {
    "Docs": {
      "docs": "enabled",
      "metrics": "disabled"
    }
  },
  "mcpServerGroups": {
    "docs": "Documentation",
    "metrics": "Operations"
  }
}
```

- `mcp` maps MCP server names to `"enabled"` or `"disabled"`.
- `mcpPresets` maps preset names to server state maps.
- `mcpServerGroups` maps MCP server preference keys to group paths. Desktop scoped assignments use a JSON `[serverKey, mcpName]` key and may target plain custom groups or custom groups nested under a server group (`@server/<encoded server key>/<group>`). Desktop and Mobile use only the exact server and MCP name. Without a match, the MCP appears in its own server group. Name-only assignments stay in the TUI.
- `behavior.iconStyle` selects `nerd` or `text` for TUI icons.
- `behavior.persistMcp` sets the default for remembering MCP states.

Malformed or unknown values are ignored safely. The Desktop settings page saves changes immediately to OpenCode's MCP Deck preferences store. Use the reload button on the Desktop settings page to read changes saved by another client without restarting.

## Preferences

MCP Deck stores preferences in OpenCode's state directory under `opencode-mcp-deck`.

## License

MIT. Original work copyright © 2026 St1ggy. See [LICENSE](LICENSE).
