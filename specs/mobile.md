# Mobile access on OpenCode 2.6.7

## OpenCode Mobile

Install either MCP Deck package globally on the registered OpenCode service the phone connects to. Both packages enable MCP Apps by default and embed the complete panel. The phone needs an MCP Apps renderer and its usual connection to OpenCode. No additional executable, service alias, credential file, model subscription or extra plugin is required for the registered service.

To change the default, open **Settings → MCP Deck → MCP Apps (Experimental)** on Desktop and find the server the phone uses. Select `/deck` directly, including in projects opened before installation. If the project is busy and needs a refresh, finish pending work or close its terminals when safe and select `/deck` again. The full GUI can manage servers running the no-GUI package. On 2.6.7, `experimental.mcp_apps` is also configurable on the server.

1. In an idle session, type `/de`, select **/deck** in the command menu and send the selected command. If the entry is missing, wait for plugin activation and reopen the menu. Sending plain text can start an ordinary model turn.
2. Approve the host's requests if prompted. The panel reads the current folder when mounted. Check the server heading, search by group or MCP name, expand a group or refresh the list.
3. Tap a switch to change a service or a whole group immediately. Deck shows no extra confirmation. OpenCode may ask for permission. A change affects **all sessions in this folder**. Refresh after a refusal, timeout or expired inventory before deciding whether to retry.

[Android 0.9.15](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/feature/media/src/main/kotlin/ai/opencode/feature/media/mcpapp/McpApp.kt) has an inline MCP Apps bridge. [iOS 0.575.12](https://github.com/anomalyco/opencode-mobile/blob/d69d73fecc6e42e604935010a5dd6aa18b0e854f/ios/OpenCode/Server/OpenCodeClient%2BCatalog.swift) supports the command menu; an MCP Apps renderer is unconfirmed. A client without a renderer may show only the tool record. There is no native form fallback.

## Server setting and first use

On command registration, initialize an unset `experimental.mcp_apps` to `true` for a global Deck installation in the registered service. Require the current process ID, authenticated loopback service and an effective `false` with no explicit value in the project or server configuration. Respect `OPENCODE_FLAGS`, explicit off, disabled mobile access and existing command names. Skip project-only installations, workspace remotes and custom `mobileSettings`. A failed check or denied write leaves the manual setup path available.

Read `GET /api/experimental/flag` on each visible server without the session directory. Show the effective server default and identify the scope in the UI. An unavailable flag has no switch. On explicit user input, recheck write access, target and current status. Send only `{"experimental":{"mcp_apps":true}}` or its `false` equivalent to `PATCH /api/experimental/config` on that server. Verify by reading back the flag. The setting applies to every MCP App. Project configuration and `OPENCODE_FLAGS` can override it. Opening Settings and invoking `/deck` never write the flag or request a server-wide reload.

[OpenCode 2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/mcp/index.ts) reads the flag when constructing a location’s MCP service, before plugin activation. Installation must not reload the service. If `/deck` cannot negotiate UI support despite an effective `true`, recheck the registered service and the exact folder. For an idle folder, use [the scoped cache eviction endpoint](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/server/src/handlers/debug.ts) (`DELETE /api/debug/location` with `location[directory]`) to rebuild its services. Other projects remain loaded. Rebuilding can reconnect MCPs in this folder. Wait for the replacement Deck registration to become active and transfer just the original session ID to its local launcher once. Revalidate the session, command ownership and negotiation. Never replay a text prompt or dispatch an arbitrary command by name.

Session history alone must not prevent first use. Check paginated session metadata in the target folder, active jobs, permissions, forms and terminals. Skip refresh on active work, an unavailable check or another refresh in progress. These checks are a snapshot; OpenCode has no atomic idle-only refresh. If scoped eviction is unavailable, stop the launch and give setup guidance.

Do not provide a server-wide reload action. If the experimental flag is missing, non-boolean or its endpoint has been retired (404/410), skip setup and scoped refresh. A rejected configuration write must not prevent command registration or other plugin features. A manual edit failure should be visible to the user. Keep every server row; replace unavailable switches with a short status. Do not guess replacement configuration keys or remove saved settings.

When the switch is retired, allow an already negotiated MCP App through the usual session and inbox checks. Do not treat authorization failures as retirement. Without app support, stop before submitting any turn and point to the switch only if available.

## Without a model

`POST /api/session/:sessionID/command` with `{"name":"deck","text":""}` runs a local launcher. OpenCode attaches `metadata.mcpApp` to a completed `deck_open` tool message. A hidden AI SDK adapter emits that single deterministic call and a completion through OpenCode's normal turn processing. This records `/deck`, a tool result and a reply in the session. It requires the host's model routing hooks and an available provider record. It does no inference and leaves the session's selected model intact. The launcher uses a per-turn marker, discards arguments and history, queues concurrent prompts and removes its tool from ordinary model contexts. On a registered service, recheck the effective flag before each launch so a manual opt-out blocks an already negotiated connection. Check the session inbox before submitting. Only dormant synthetic steers (such as a completed shell result) may accompany the launch. Submit the marker with `steer` so it joins those notifications in a single local step; a queued marker would wake the selected model first. Leave other pending input untouched. The panel sends no chat messages.

The plugin registers an unpooled `deck` transport on demand, bound to a random loopback port with a private per-location bearer token. It never edits the MCP configuration. The transport may appear in the host's MCP inventory. Keep it connected while using the panel. Use `mobile: true` for early registration when reopening historical panels, or `deckCommand: false` or `mobile: false` to opt out. An existing command or server named `deck` takes precedence. Failure to register mobile access must leave the Desktop RPCs available.

The [OpenCode client](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/mcp/client.ts) negotiates `io.modelcontextprotocol/ui` with `text/html;profile=mcp-app` and supplies `ai.opencode/sessionID`. Without negotiation the transport exposes no tools or resources and `/deck` stops before submitting a turn. `open` returns a static label and references `ui://deck/panel.html`. The sandbox communicates through the host bridge only. OpenCode enforces [visibility and session permissions](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/tool/mcp.ts) for the App-only `deck_inventory` and `deck_change` operations. Keep stricter host permissions. The display never receives service credentials or native MCP definitions.

## Sidebar

Use the Desktop `buildPanelView` tree, saved assignments, scoped server overrides, sibling order, row order and subgroup positions. Hide the panel's own transport, absent services and empty groups. Preserve exact MCP names and case; show distinct titles as secondary text. Match the sidebar's chevrons, hierarchy, group totals, automatic server badge and right-aligned switches. Omit settings, editing, drag controls and their spacing. Filtering keeps matching ancestors and does not limit a group action to the visible rows.

Match the Desktop search placeholder and accessible label: `Search in {{folder}}` / `在 {{folder}} 中搜索`. Use the last directory component, ignoring trailing slashes of either kind. Preserve a root path and use the generic sidebar search label for an empty path.

Use 15 px list text and the [Android OpenCodeSwitch](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/core/src/main/kotlin/ai/opencode/core/ui/OpenCodeFormControls.kt) proportions: a 40 × 24 px rounded track, 18 px thumb and 48 px touch target. Use flat, borderless tracks and thumbs, OpenCode blue when on, neutral gray when off and reduced opacity when disabled. Retain keyboard focus indicators.

On mobile, report the full height of the list. [Android](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/feature/media/src/main/kotlin/ai/opencode/feature/media/mcpapp/McpAppView.kt) limits the WebView to 480 dp and checks its scroll range before keeping a drag. Let that view scroll the whole panel, including the heading and search. While typing, keep the field at the top of a compact, stable preview. Done and the keyboard search action restore the full filtered list. Respect text composition. Tapping a result should finish editing and submit the change without reopening the keyboard.

On Desktop, keep the search field above the scrolling list and use the host's advertised maximum height. [OpenCode 2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/features/mcp-apps/src/view.rs) forwards inline wheel events only at its 640 px ceiling.

Match only the exact server and MCP name as described in `groups.md`. Unassigned MCPs belong to their own server group. Use the Desktop server display name for the heading and automatic group, falling back to the service hostname. Use Desktop language when supplied, then the client's locale, with English fallback. Follow the host theme. Refresh after Desktop changes.

The full Desktop plugin checks for an active MCP Deck server plugin and sends each visible, ready server only its own `Servers.List()` key, display name and the supported interface language through `desktopPresentation`. Repeat on changes and retry unavailable peers. This runs independently of optional group sync. Both server variants cache the last received values in plugin storage, shared by that server’s directories and clients. If several Desktops name the same server differently, the last update wins. Use the server key for the folder preference scope. A presentation update alone must never change preferences, choose an endpoint or grant permissions.

Approve the Desktop plugin if OpenCode requests trust. Refresh `/deck` after a Desktop rename or first connection. Before first contact, use the client locale and service hostname. If the registered service address matches saved assignments and no local override exists, use those scoped groups until Desktop supplies the alias. `mobileServerKey`, `mobileServerName` and `mobileLanguage` remain optional explicit overrides. No server name or switch list is included in the package.

A group connects eligible disabled members first. Otherwise it disconnects eligible enabled members. Include each descendant once and skip pending, unknown and read-only rows. Keep the list visible and disable switches until the host responds. Preserve search and folding across changes.

Both plugin variants follow the Desktop sidebar’s effective `persistMcp` setting, including folder overrides. Before switching, save the desired state under the local directory or the remote `[server key, directory]` scope. Use the shared preferences lock and reducer. Save a whole group once, including writable members already in the desired state. Leave unrelated preferences alone. A failed preference write stops the operation. As on Desktop, a later connection failure leaves the desired state available for restoration. With persistence off, change only live connections.

## Runtime access

**On a registered OpenCode background service switching works without plugin options.** The [2.6.7 server plugin API](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/plugin/src/promise/mcp.ts) exposes listing, configuration transforms and reload only. Runtime switches use the existing authenticated loopback API. Require the current process ID, a loopback URL and a password in the account’s `service.json`. Use the registered service only for this process. Never persist its credentials.

- **Automatic discovery:** use the current folder’s live MCP list, including dynamic plugin registrations. Require the plugin and loopback inventories to agree before switching. Preserve case. Names may contain letters, numbers, combining marks, dots, underscores and hyphens. Skip unsafe path segments and `deck`. Retain a digest of native definitions from `/api/config` to detect configuration edits. Plugin registrations need no matching native definition. Never show commands, headers or environment values. Only approve actions in trusted projects: connecting a local MCP can launch the project’s configured command.
- **Optional restrictions:** set `mobileWritable` to `[]` for read-only access, or to an explicit list of reviewed names to replace discovery on that service. An invalid list, unavailable configuration or mismatched registration must never broaden access.
- **One approved folder:** set the absolute `mobileSettings` path as below and follow the private file instructions in step 3 of the standalone instructions. This option takes precedence even when the file is invalid. Keep other plugins, options and stricter permissions. The `package` path points to the selected extracted package directory.

```json
{
  "plugins": [
    {
      "package": "/home/example/.local/share/mcp-deck/full",
      "options": { "mobileSettings": "/home/example/.config/mcp-deck/private.json" }
    }
  ],
  "permissions": [
    { "action": "deck_inventory", "resource": "*", "effect": "ask" },
    { "action": "deck_change", "resource": "*", "effect": "ask" }
  ]
}
```

A one-use inventory token expires after 60 seconds. A refresh supersedes the previous token for that session. Recheck the session, registration or private file, layout, service identity and inventory against the inventory snapshot plus verified changes before each write. Stop on mismatch, failure or expiry. Verify each change by readback and report partial progress. Earlier successful changes remain in effect. The host lacks atomic compare-and-set; concurrent updates can intervene. Never retry automatically or write native configuration. Remote workspace IDs stay read-only.

## Standalone stdio distribution

This optional distribution uses the same panel for one explicitly approved folder. It has no plugin launcher, Desktop presentation or saved layout. Its host must open `deck_open` directly to avoid a model request. Use it separately from the integrated `deck` transport. The stdio process trusts its host to enforce permissions and supply session identity. Use an existing local endpoint and protect its private configuration. The plugin packages already include their own panel.

1. Use the snapshot's `mobile/deck.mjs` with Node 22+ on Linux or WSL, or `mobile/deck.exe` on Windows x64. From a source checkout, `bun run build:mobile` and `bun run build:mobile:windows` emit those files under `vibe/mobile/`.
2. Copy the desired file to a trusted directory. For example, from the extracted snapshot root, use one command:

   ```sh
   install -Dm644 mobile/deck.mjs "$HOME/.local/share/mcp-deck/deck.mjs"
   ```

   ```powershell
   $dest = Join-Path $env:LOCALAPPDATA 'MCP-Deck'
   New-Item -ItemType Directory -Force $dest | Out-Null
   Copy-Item .\mobile\deck.exe $dest
   ```

3. Create a private UTF-8 JSON file outside the repository, readable only by the account running OpenCode. Replace the sample port with the **existing** port and the directory with the exact absolute local OpenCode location, including case. The only supported origin is `http://127.0.0.1:<port>` with no trailing slash. If Basic auth is required, supply the existing `password` in this private file only (`username` defaults to `opencode`). Never include credentials in tool arguments, project configuration or screenshots.

   ```json
   {
     "origin": "http://127.0.0.1:4096",
     "directory": "/home/example/work",
     "writable": []
   }
   ```

   Standalone switches affect runtime connections only. An absent or empty `writable` list keeps every server read-only. To permit a change, add only reviewed native server names, for example `["example"]`. Allowed names have 1–128 ASCII letters, digits, hyphens or underscores. `deck` cannot change itself. Approval applies by name; recheck it after changing server definitions. The file is read when the stdio process starts.

4. Merge the following keys into trusted OpenCode configuration for the chosen folder. Preserve existing settings, other servers and stricter permission rules. Use the exact name `deck`, leave `cwd` unset and replace every sample path. Use the absolute path from `command -v node` in the server environment. For Windows use a two-element command such as `["C:\\Users\\example\\AppData\\Local\\MCP-Deck\\deck.exe", "C:\\Users\\example\\AppData\\Local\\MCP-Deck\\private.json"]` and a Windows folder in the private file. Keep both files on the server side of the connection.

   ```json
   {
     "experimental": { "mcp_apps": true },
     "mcp": {
       "servers": {
         "deck": {
           "type": "local",
           "protocol": "legacy",
           "pool": false,
           "codemode": false,
           "command": [
             "/usr/bin/node",
             "/home/example/.local/share/mcp-deck/deck.mjs",
             "/home/example/.config/mcp-deck/private.json"
           ]
         }
       }
     },
     "permissions": [
       { "action": "deck_inventory", "resource": "*", "effect": "ask" },
       { "action": "deck_change", "resource": "*", "effect": "ask" }
     ]
   }
   ```

5. Open the panel in a compatible host. Refresh after a timeout or denial. Restart the process after editing the private file.
6. To remove the standalone distribution, remove its server entry and only its own permission rules. Delete its executable and private file. Keep shared flags in use elsewhere.

## Phone verification scope

- Test both package variants with an isolated OpenCode 2.6.7 service. Verify the command, local-only turn, zero usage, MCP App metadata, HTML, session permission checks, app-only visibility and absence of forms. Disable MCP Apps and verify that no turn is submitted.
- With the flag absent, install each variant on a fresh registered service and open `/deck` on the first attempt with no manual setup. Repeat with a project already open, an upgrade from the public version and a session containing a shell result. Check that the original history remains, exactly one panel opens per command, and only the local adapter runs. Check a blocked same-folder terminal, an unaffected terminal in another folder, queued input and multi-page history. Start with explicit off and verify the guidance. Enable it from the plugin and open `/deck` in the original project. Disable it and check immediate refusal without reloading. Preserve unrelated configuration and JSONC comments. Exercise write denial, an overridden flag, a missing field and retired endpoints with and without successful app negotiation.
- Compare names, ordering and levels against the Desktop sidebar. Test a renamed server, stale inventory, mixed nested group, plugin-only MCPs, read-only rows, direct individual and group changes, and Desktop preference readback with persistence on and off. Use disposable services for writes.
- Use the official Android command serializer and MCP Apps bridge with a sandboxed WebView fixture. Check themes, narrow screens, long names, folding, filtering, single-tap changes, duplicate taps, denial and verified changes. Keep simulated results separate from real Android and iOS device checks. Confirm actual rendering and interaction on each supported release before claiming device support.
- Archive and delete dedicated test sessions on the original host by exact ID.
