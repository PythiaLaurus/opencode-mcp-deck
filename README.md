# OpenCode MCP Deck

OpenCode MCP Deck is an MCP-only plugin for OpenCode TUI and OpenCode Desktop. It provides a focused place to review, organize, connect, disconnect, and save the state of your MCP servers.

The project is derived from [OpenCode Navigator](https://github.com/St1ggy/opencode-navigator). Existing MCP Deck preferences, group assignments, presets, and remembered MCP states are retained across updates.

See the [changelog](CHANGELOG.md) for release notes.

## Features

- Search MCP servers and groups from the sidebar or Desktop side panel.
- Connect or disconnect individual MCP servers and whole groups with native switches and in-place progress feedback.
- In the TUI, bookmark frequently used MCP servers to keep favorites first.
- Organize servers into shared MCP groups, including nested groups created from the section or any group with its hover **+** button, collapsible group sections, and hover drag handles for moving MCPs between groups, with assignments retained for servers that are not present in the current workspace.
- Save shared MCP presets, preview their changes, and apply them to the current connection states.
- Remember MCP server states globally or per folder, with automatic reconnection and disconnection on future sessions.
- Clear remembered states without changing the current connections.
- Use the Desktop settings page for MCP groups with per-MCP configuration, organized connection settings, presets, reload, and version information.
- Review and edit each MCP server's native OpenCode fields from its MCP group row while preserving JSON/JSONC comments and unrelated settings.
- English and Simplified Chinese Desktop translations, with English fallback for other interface languages.

## Installation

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

Install through OpenCode's plugin manager:

```sh
opencode plugin add opencode-mcp-deck
```

Alternatively, add the package to the global server configuration, `~/.config/opencode/opencode.json` (or the equivalent XDG path):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-mcp-deck"]
}
```

Merge the package entry with existing plugins rather than replacing the configuration. OpenCode Desktop 2.6.0 or newer loads the plugin's native GUI from this global configuration. On first use, Desktop asks you to approve the plugin's `server-write` capability before the panel can read preferences or change MCP connections.

TUI and Desktop share the same MCP preferences on the connected server. If you use both OpenCode 1.x and 2.x, keep each installation's configuration compatible with the OpenCode version that loads it.

### Multiple servers in one Desktop

Enable the full package on Desktop's local server. On each remote server, use a **peer** copy of the same version. A peer keeps the server plugin, RPC and TUI. Desktop then uses the local interface for every connected server, even in a remote session. A full package on a remote server can take over the interface and limit **All servers** to that server alone.

From the unpacked full package, create a new directory for the peer:

```sh
node scripts/create-peer.mjs ../mcp-deck-peer
```

Copy the resulting directory to the remote machine and set its global `plugins` entry for MCP Deck to that directory's absolute path. Replace any existing full MCP Deck entry on that peer. Keep unrelated plugins intact. Generate a fresh peer directory for each upgrade. A machine running its own standalone Desktop needs the full package to provide its own GUI.

### TUI corner font (optional)

The TUI uses rounded multiline selections when Nerd Font mode is active. Install the bundled fallback font on the computer displaying the terminal, even when OpenCode runs over SSH:

```sh
npx --yes --package=opencode-mcp-deck opencode-mcp-deck-font
```

Fully quit and reopen the terminal after installing. Keep your existing Nerd Font selected; the extra font supplies only the rounded corner glyphs. To remove it:

```sh
npx --yes --package=opencode-mcp-deck opencode-mcp-deck-font --uninstall
```

If you prefer not to install the font, turn off **Multiline corner font** in MCP Deck TUI settings and restart the terminal.

## Using MCP Deck

### Desktop

Open **Open MCP Deck** from the command palette or the **+** menu in the session side panel.

- The panel header has refresh and settings controls. Manage and apply presets in Settings.
- Search filters the visible MCP servers and groups while keeping the full server list available for connection actions.
- Each server row has a connection switch and status information. Errors open a details dialog with the full server error.
- Group headings show the server count and a group-wide connection switch. Group switches act on all servers in the group, including servers hidden by a search filter.
- MCP presets list the planned connection changes before you confirm **Apply**. Applying a preset changes the current connection states immediately; if **Remember MCP states** is enabled, the preset also updates the remembered states for the selected scope.
- **MCP Deck settings** opens the Desktop settings page. It is also available from OpenCode Settings → MCP Deck.
- **MCP groups** lists the MCPs visible to the current Desktop plugin. Drag rows to arrange MCPs within a group or across groups. See **MCP groups and native configuration** below for storage, filtering, and deletion behavior.

### Remembered MCP states

In **Connection settings**, enable **Remember MCP states** to save each server's on/off choice. Servers remembered as on reconnect automatically; servers remembered as off are disconnected automatically. **Clear remembered states** removes saved remembered choices without changing current connections.

The **Remembered settings scope** selector controls remembered connection settings only:

- **All folders** applies to every folder unless that folder has its own saved remembered settings.
- **This folder — \<folder\>** applies only to the current folder and overrides All folders.

From the home screen, the scope selector is limited to **All folders**. Open MCP Deck settings from a session's side panel and choose **This folder** in the dropdown to edit that folder's override.

MCP groups and MCP presets are shared across all folders and are not limited to the selected remembered-settings scope.

### MCP groups and native configuration

**Home → Settings → MCP Deck** lists MCPs from all connected servers. A session opens with its own server selected. Choose **All servers** to see the full inventory. Returning Home or changing the Home server clears search and restores the full list. If servers are missing, check the local plugin's trust prompt in **Settings → Extensions → Plugins** and the remote installations under **Multiple servers in one Desktop**. Separate OpenCode installations keep their own preferences unless you enable **Group sync**.

- **Server** badges identify automatic groups by server key, even when display names match. These groups hide while their whole subtree is empty. They can be reordered but cannot be deleted.
- Use **+** to create a custom group or subgroup. Custom groups stay when emptied. Names are case-sensitive among siblings: `Core` and `core` can coexist, and a custom group may share a server's display name. `/` separates path segments.
- In Settings or the side panel, hover to reveal a grip. Drag an MCP onto a custom group's heading or the space just above it to join that group. A highlighted heading identifies the destination. On an MCP row, the upper half inserts above and the lower half inserts below. A line shows the exact position. The gap and heading edges place the MCP before the first visible row when expanded. To return an MCP to its server group, use the labeled strip at the bottom or drop directly on that server's heading or rows. A server group and its children accept only that server's MCPs.
- In Settings, hover a custom group to rename or delete it. In either view, drag a group grip onto the middle of another heading to nest it, or onto the top edge to place it before that group. To put a subgroup before the first MCP, drop on the lower edge of the expanded heading or the top quarter of its first MCP. Drop a custom group on the rest of that row or on any later MCP to nest it in that row’s group, directly below the MCP. If the row is filtered out or unavailable, the subgroup appears with the other children. The gap above a heading places the dragged group before it, and the bottom strip moves it to the end. Keep a subtree within shared groups or within one server. Server roots can only be reordered.
- **Undo** appears beside the MCP title for 10 seconds after a group edit, drag or confirmed deletion. It fades over the last 0.4 seconds unless reduced motion is enabled. The same action is available in Settings. A new change starts a fresh 10-second window. Switching sessions or reloading the plugin clears it. A conflicting change cancels undo. Other preferences are preserved.
- The panel count and switch include all descendants, even collapsed and search-hidden members. Both views share ordering and collapse state within the same plugin instance. The side panel names the folder in the search field (hover for its full path) and lists only groups with matching MCPs in that folder, including their ancestors. When a group loses its last MCP, a short notice takes the place of its heading. The Undo button stays in place. Empty groups remain available in Settings. Settings also shows native configuration sources and **Edit** actions.
- Confirming deletion of a nested group moves its MCPs and child groups up one level. Deleting a top-level group removes its subtree and returns its MCPs to their own servers.

### Automatic group sync

Home reads and edits the combined layout on Desktop's local server, including when a remote project is selected. Presets and connection preferences stay on the selected server. Session panels use the session server's layout.

In **Home → Settings → MCP Deck → Group sync**, turn on each trusted remote server you want to include. Install and enable this version of MCP Deck on the local and remote servers. New servers start disconnected from group sync. Use one Desktop as the coordinator.

- Desktop shares custom group paths (including empty groups), sibling order and deletions. Each server exchanges only its own server groups, MCP assignments and row order with Desktop. A `browse` on one server can belong to a different group from a `browse` on another. Connection settings, credentials, presets and native configuration stay on their original servers.
- On the first sync, Desktop combines paths from both sides. Explicit Desktop assignments take precedence over conflicting remote ones. After that it compares both layouts with the last confirmed version. Independent edits merge. When both sides change the same assignment or ordering, Desktop takes priority. Deletions propagate, including changes made while a peer was disconnected.
- The local Desktop plugin coordinates sync over existing OpenCode connections. When only a remote session plugin is active, changes stay on that server until the local plugin runs again. Returning to **Home** resumes sync automatically. **Pending sync** includes a reason when available. **Last synced** records the last confirmed update or reconnection. Each peer keeps up to 16 recent shared path edits to follow renames and moves. Undo of a remote deletion also relies on that server's in-memory history; apply it promptly, before restarting or making more edits. Turning off a server pauses updates and keeps the last layout on both machines.

### Connection labels

**Off by default in config** means the native MCP entry sets `disabled: true`. Settings shows configuration only. Check the side panel for the current folder's live connection state. A manual connection or a remembered preference can override the startup default.

### Editing native configuration

- Only existing MCP server entries are edited. Adding, replacing, and deleting servers is not part of this editor.
- Only the changed native fields are written to the server's highest-precedence source entry in that file. JSONC comments, formatting, credentials, environment variables, headers, and other servers are preserved.
- Changes apply immediately: each switch or selector change writes that field, and timeout edits apply after a short pause, on Enter, or when leaving the field. MCP Deck checks that the target server, source file, and file contents have not changed before each write.
- A source configuration file may be shared with other folders or projects. Edits apply wherever that file is loaded.
- Native configuration fields belong to OpenCode. MCP Deck connection states and remembered settings are managed separately in **Connection settings**.

### TUI

Open the MCP Deck sidebar and use the MCP section to filter, connect, disconnect, and favorite servers. In MCP settings you can manage groups, remembered states, and presets.

- Press `Ctrl+Shift+F` to focus the MCP Deck sidebar, then use arrow keys or `j`/`k` to navigate.
- Press `Ctrl+Shift+B` for the shortcut bar, where `h` toggles the sidebar and `m` focuses the MCP section.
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
- `mcpServerGroups` maps MCP server preference keys to group paths. Desktop scoped assignments use a JSON `[serverKey, mcpName]` key and may target plain custom groups or custom groups nested under a server group (`@server/<encoded server key>/<group>`); legacy bare MCP-name assignments remain as fallback.
- `behavior.persistMcp` sets the default for remembering MCP states.

Malformed or unknown values are ignored safely. The Desktop settings page saves changes immediately to OpenCode's MCP Deck preferences store. Use the reload button on the Desktop settings page to read changes saved by another client without restarting.

## Preferences

MCP Deck stores preferences in OpenCode's state directory under `opencode-mcp-deck`.

## License

MIT. See [LICENSE](LICENSE).
