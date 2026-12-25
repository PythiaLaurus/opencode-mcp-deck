# OpenCode MCP Deck

OpenCode MCP Deck is an MCP-only plugin for OpenCode TUI and OpenCode Desktop. It provides a focused place to review, organize, connect, disconnect, favorite, and save the state of your MCP servers.

The project is derived from [OpenCode Navigator](https://github.com/St1ggy/opencode-navigator). Existing MCP Deck preferences, group assignments, presets, and remembered MCP states are retained across updates.

See the [changelog](CHANGELOG.md) for release notes.

## Features

- Search MCP servers and groups from the sidebar or Desktop side panel.
- Connect or disconnect individual MCP servers and whole groups with native switches and in-place progress feedback.
- Bookmark frequently used MCP servers to keep favorites first.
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

- The panel header shows the current preset match, a refresh control, and a settings button.
- Search filters the visible MCP servers and groups while keeping the full server list available for connection actions.
- Each server row has a connection switch, favorite control, and status information. Errors open a details dialog with the full server error.
- Group headings show the server count and a group-wide connection switch. Group switches act on all servers in the group, including servers hidden by a search filter.
- MCP presets list the planned connection changes before you confirm **Apply**. Applying a preset changes the current connection states immediately; if **Remember MCP states** is enabled, the preset also updates the remembered states for the selected scope.
- **MCP Deck settings** opens the Desktop settings page. It is also available from OpenCode Settings → MCP Deck.
- **MCP groups** lists existing MCP servers from every connected OpenCode server in one place, independent of the active session. By default each server's MCPs are grouped under an OpenCode server group identified by the server's unique key (so servers that share a display name stay distinct); a custom group assignment overrides the server default. Server groups carry a rounded **Server** badge, automatically disappear while they contain no MCPs, and cannot be deleted directly. Custom groups have no badge and can be created with the **+** button beside **MCP groups**, beside any server group, or beside any custom group (buttons are revealed together with ancestor groups while hovering). Sibling groups under the same parent cannot share the exact same name (comparison is case-sensitive, so `Core` and `core` are distinct groups), including custom groups nested under a server group; a top-level custom group may still share a server's display name and remains a separate group. Collapse or expand any group from its chevron button. Hover an MCP row to reveal its left drag handle without shifting the row content, and drag it onto a group to change its group. Drop an MCP on the outermost MCP groups area (or onto its server group) to return it to its server default group. Custom groups also show a delete button on hover (with confirmation): deleting a top-level group removes it with all its subgroups and returns their MCPs to their server default groups, while deleting a nested group (including one directly under a server group) merges its MCPs and subgroups into its parent group. Drag the group grip handle to reorder sibling custom groups in Settings or the side panel. Use the search field and server filter to find MCPs; entering Settings from an active session selects that session's server by default (marked **current**), while **All servers** shows every server. Each row shows the server status, the full source configuration path, and an **Edit** button for that MCP's native fields: enabled state, Code Mode, connection pool, protocol, and startup, catalog, and execution timeouts. Changes apply immediately, preserving comments, formatting, credentials, and unrelated settings in the source file; OpenCode reloads configuration automatically.

### Remembered MCP states

In **Connection settings**, enable **Remember MCP states** to save each server's on/off choice. Servers remembered as on reconnect automatically; servers remembered as off are disconnected automatically. **Clear remembered states** removes saved remembered choices without changing current connections.

The **Remembered settings scope** selector controls remembered connection settings only:

- **All folders** applies to every folder unless that folder has its own saved remembered settings.
- **This folder — \<folder\>** applies only to the current folder and overrides All folders.

From the home screen, the scope selector is limited to **All folders**. Open MCP Deck settings from a session's side panel and choose **This folder** in the dropdown to edit that folder's override.

MCP groups and MCP presets are shared across all folders and are not limited to the selected remembered-settings scope.

### MCP groups and native configuration

**MCP groups** in Desktop settings is the single list of MCP servers from every connected OpenCode server, independent of the active session. Server default groups are identified by the server's unique key rather than its display name, show a rounded **Server** badge, disappear automatically when they contain no MCPs (directly or in nested groups), and cannot be deleted. Server-scoped custom group assignments are saved per OpenCode server and override the default group; MCPs without a custom assignment are grouped under their OpenCode server group. Groups are nested filesystem-like entities: use the **+** button beside **MCP groups**, a server group, or a custom group to add a child; each group name is a single segment and cannot contain `/`. Sibling groups under the same parent cannot share the exact same name (case-sensitive, so `Core` and `core` are distinct groups), including custom groups nested under a server group; a top-level custom group may share a server's display name and remains a separate group. Custom groups have no **Server** badge and expose the delete action. Groups and ancestor **+** buttons appear while hovering a group area. Each group has a chevron button to collapse or expand its rows and nested children. Hover an MCP row to show its left grip handle, then drag the row onto a custom group to move it there; custom groups under a server group accept only that server's MCPs. Drop an MCP on its server group or the outermost MCP groups area to remove its custom assignment and return it to its server default group. Drag a custom group's grip handle to reorder sibling groups in Settings and the side panel, and the order is shared. Deleting a top-level group removes its whole subtree and returns assigned MCPs to their server default groups; deleting a nested group (including one directly under a server group) merges its MCPs into its parent (the server default when the parent is the server group) and reparents its own subgroups under that parent. Hover handles are overlaid in the left margin so they do not shift row content. The settings list includes a search field and server filter; entering from an active session preselects its server with a **(current)** marker, and **All servers** shows every server. Rows in a custom group still show which server they come from.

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
