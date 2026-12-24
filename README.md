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
- **MCP groups** lists existing MCP servers from every connected OpenCode server in one place, independent of the active session. By default each server's MCPs are grouped under that OpenCode server's name; a custom group assignment overrides the server default. Use the **+** button beside **MCP groups** to add a top-level group, or the **+** button beside any group (revealed together with its ancestor groups while hovering) to add a nested group. Collapse or expand any group from its chevron button. Hover an MCP row to reveal its left drag handle without shifting the row content, and drag it onto a group to change its group. Custom groups also show a delete button on hover (with confirmation): deleting a top-level group removes it with all its subgroups and returns their MCPs to their server default groups, while deleting a nested group merges its MCPs and subgroups into its parent group. Drag the group grip handle to reorder sibling groups in Settings or the side panel. Use the search field and server filter to find MCPs; entering Settings from an active session selects that session's server by default (marked **current**), while **All servers** shows every server. Each row shows the server status, the full source configuration path, and an **Edit** button for that MCP's native fields: enabled state, Code Mode, connection pool, protocol, and startup, catalog, and execution timeouts. Changes apply immediately, preserving comments, formatting, credentials, and unrelated settings in the source file; OpenCode reloads configuration automatically.

### Remembered MCP states

In **Connection settings**, enable **Remember MCP states** to save each server's on/off choice. Servers remembered as on reconnect automatically; servers remembered as off are disconnected automatically. **Clear remembered states** removes saved remembered choices without changing current connections.

The **Remembered settings scope** selector controls remembered connection settings only:

- **All folders** applies to every folder unless that folder has its own saved remembered settings.
- **This folder — \<folder\>** applies only to the current folder and overrides All folders.

From the home screen, the scope selector is limited to **All folders**. Open MCP Deck settings from a session's side panel and choose **This folder** in the dropdown to edit that folder's override.

MCP groups and MCP presets are shared across all folders and are not limited to the selected remembered-settings scope.

### MCP groups and native configuration

**MCP groups** in Desktop settings is the single list of MCP servers from every connected OpenCode server, independent of the active session. Server-scoped custom group assignments are saved per OpenCode server and override the default group; MCPs without a custom assignment are grouped under their OpenCode server's name. Groups are nested entities: use the **+** button beside **MCP groups** for a top-level group or beside a group for a subgroup; group names cannot contain `/`. The group and ancestor **+** buttons appear while hovering a group area. Each group has a chevron button to collapse or expand its rows and nested children. Hover an MCP row to show its left grip handle, then drag the row onto a group to move it there; drop on the server's default group to remove its custom assignment. Drag a custom group's grip handle to reorder sibling groups in Settings and the side panel, and the order is shared. Custom groups can be deleted from their hover action. Deleting a top-level group removes its whole subtree and returns assigned MCPs to their server default groups; deleting a subgroup merges its MCPs directly into its parent and reparents its own subgroups under that parent. Hover handles are overlaid in the left margin so they do not shift row content. The settings list includes a search field and server filter; entering from an active session preselects its server with a **(current)** marker, and **All servers** shows every server. Rows in a custom group still show which server they come from.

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
- `mcpServerGroups` maps MCP server names to group names.
- `behavior.persistMcp` sets the default for remembering MCP states.

Malformed or unknown values are ignored safely. The Desktop settings page saves changes immediately to OpenCode's MCP Deck preferences store. Use the reload button on the Desktop settings page to read changes saved by another client without restarting.

## Preferences

MCP Deck stores preferences in OpenCode's state directory under `opencode-mcp-deck`.

## License

MIT. See [LICENSE](LICENSE).
