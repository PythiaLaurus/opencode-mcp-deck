# Mobile access on OpenCode 2.6.7

## OpenCode Mobile

[OpenCode Mobile](https://opencode.ai/mobile) connects to OpenCode running on your computer. Install one MCP Deck plugin variant on the server the phone uses. Both variants register `/deck`. The server plugin cannot add a permanent button to the native Android or iOS composer.

1. In an existing phone session, start with an empty input and type `/de` to filter the command menu. Tap **/deck** (MCP Deck). If it remains selected in the input, tap **Send**. Use the selected command by itself, without attachments. If no command is listed or the input remains plain text, stop. Sending a plain message can invoke the model. See [mobile issue #123](https://github.com/anomalyco/opencode-mobile/issues/123).
2. Approve the read if asked. Check the server name and folder, then look for **▾** group rows. Each shows connected / total, including nested groups. The indented rows show individual server states. Scroll down for **Refresh** or **Close**. Dismiss a request to cancel.
3. On a [registered service](#without-a-model), select a group or one server and submit. Check the operation and the exact server names in the second form. Choose **Confirm** or **Back**, then answer any host permission request. Changes affect all sessions in this folder. No model or MCP Apps support is needed.

### Session groups

Title the switch list with the current Desktop server name. Use the service hostname until the display name arrives. Refresh the title with the list and keep the read-only status and confirmation prompts intact.

Use one language for each `/deck` session form. The command API does not supply a client locale. Set the server plugin option `mobileLanguage` to `zh` or `en` to choose explicitly. Otherwise, follow Desktop’s language when available, then the process locale. Use “MCP Deck” in the command menu until a language is known. Each directory refreshes its cached command description when `/deck` opens or refreshes. Keep names unchanged. Put the status and proposed action in the same indented label, for example `browse · Connected → Disconnect`. Omit option descriptions so the native client does not start a second line at the left edge. Let long labels wrap.

On [Desktop 2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/crates/session-view/src/dock/question/shared.rs#L284), the client adds shortcut badges to the first nine choices. The server cannot hide them. The Android and iOS request rows do not add these badges. [Desktop prefers the field description](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/crates/session-view/src/dock/question/mod.rs#L344), so include the current prompt and folder there. This also keeps the confirmation scope and result visible on Desktop.

Use the active server's saved MCP Deck assignments, sibling order, row order and subgroup anchors. Hide absent servers and empty groups. Use the Desktop server key to resolve preferences. The current session always determines the connection target. A scoped assignment overrides a bare name. The server default contains unassigned services and that server's own subgroups.

Both packages bundle the same `buildPanelView` function as the Desktop sidebar. Use the live MCP `name` with its original spelling and case, including when a server advertises a different title. Indent each subgroup by two full-width spaces and the services under each heading by three more. On refresh, pick up the current layout for this server.

The full Desktop plugin checks for an active MCP Deck server plugin and sends each visible, ready server only its own `Servers.List()` key, display name and the supported interface language through `desktopPresentation`. Repeat on changes and retry unavailable peers. This runs independently of optional group sync. Both server variants cache the last received values in plugin storage, shared by that server’s directories and clients. If several Desktops name the same server differently, the last update wins. Never use this data to choose an endpoint, grant permissions or change preferences.

Approve the Desktop plugin if OpenCode requests trust. Refresh `/deck` after a Desktop rename or first connection. Before first contact or without Desktop, use the process locale and the local hostname. If the registered service address matches saved assignments and no local override exists, use its scoped groups with an “Ungrouped” heading until Desktop supplies the alias. `mobileServerKey`, `mobileServerName` and `mobileLanguage` remain optional explicit overrides. A manually selected peer without a matching display name falls back to “Ungrouped”. No server name or switch list is included in the package.

A group connects its eligible disabled members if any exist. Otherwise it disconnects the eligible enabled members. Pending, unknown and read-only services stay visible and are skipped. A parent includes each descendant once. Confirmations list only the proposed changes. The result counts verified changes, while the group row counts all connected services. Refresh for the latest state. The command leaves saved preferences and native configuration unchanged. Existing Desktop restore behavior may reapply remembered choices.

The [Android command client](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/server/src/main/kotlin/ai/opencode/server/live/LiveCatalog.kt) and [iOS command client](https://github.com/anomalyco/opencode-mobile/blob/d69d73fecc6e42e604935010a5dd6aa18b0e854f/ios/OpenCode/Server/OpenCodeClient%2BCatalog.swift) load commands from `GET /api/command`. The menu can be incomplete until plugin activation. The [Android request dock](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/feature/composer/src/main/kotlin/ai/opencode/feature/composer/RequestDockAnswer.kt) and [iOS request dock](https://github.com/anomalyco/opencode-mobile/blob/d69d73fecc6e42e604935010a5dd6aa18b0e854f/ios/OpenCode/Composer/RequestDockAnswer.swift) display a single string field inline. They prefer its title over its description. Keep the exact folder in `metadata.message` on every screen, include a short title and use required, fixed choices without a default answer.

The optional MCP App runs as a separate stdio server on the computer. It lists, filters and switches individual runtime connections in one local folder. It never writes configuration or MCP Deck preferences. [Android 0.9.15](https://github.com/anomalyco/opencode-mobile/blob/34e14353b5925e324426523cb4be295436eaab98/android/feature/media/src/main/kotlin/ai/opencode/feature/media/mcpapp/McpApp.kt) has an inline MCP Apps bridge. The initial `deck_open` tool request can involve a model. MCP Apps support on iOS is unconfirmed.

## Without a model

A client integrating the command can call `session.command({sessionID, name: "deck", text: ""})` after plugin activation. The route is `POST /api/session/:sessionID/command` with `{"name":"deck","text":""}`. The [session handler](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/command.ts) runs the registered callback. MCP Deck never submits a prompt, message or tool call to the model.

Select a service to inspect its status, refresh, or close the form. Reading uses `ctx.mcp.list()` under the session's `deck_inventory` permission. This needs no API address, additional runtime, MCP server named `deck` or `experimental.mcp_apps` flag. The command ignores arguments. Set the plugin option `deckCommand` to `false` to opt out. A previously registered `deck` visible at setup is left alone. If listing or registering commands fails, the existing defaults, preferences and native configuration RPCs must remain available.

**On a registered OpenCode background service switching works without plugin options.** The [2.6.7 server plugin API](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/plugin/src/promise/mcp.ts) exposes listing, configuration transforms and reload only. Runtime switches use the existing authenticated loopback API. Require the current process ID, a loopback URL and a password in the account’s `service.json`. Never create a listener or save credentials.

- **Automatic discovery:** read the current folder’s `/api/config` documents, including project configuration. Offer switches for live names matching configured `mcp.servers` entries of type `local` or `remote`. Preserve case. Names may contain letters, numbers, combining marks, dots, underscores and hyphens. Skip unsafe path segments and `deck`. Entries supplied only by plugins stay read-only. Retain a digest of the definitions during review to detect edits. Never show commands, headers or environment values. Only approve actions in trusted projects: connecting a local MCP can launch the project’s configured command.
- **Optional restrictions:** set `mobileWritable` to `[]` for read-only access, or to an explicit list of reviewed names to replace discovery on that service. An invalid list, unavailable configuration or mismatched registration must never broaden access.
- **One approved folder:** set the absolute `mobileSettings` path as below and follow the private file instructions in step 3. This option takes precedence even when the file is invalid. Keep other plugins, options and stricter permissions. The `package` path points to the selected extracted package directory.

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

Each form expires after 60 seconds. Reopening `/deck` supersedes the previous form for that session. Only confirmed changes proceed to `deck_change`. Before each individual write, recheck the registration or private file, the owning session, layout and inventory against the reviewed snapshot plus verified changes. Stop on a mismatch, failure or expiry. Earlier changes are retained. Refresh before retrying. Remote workspace IDs keep the command read-only. The optional stdio app has its own configuration.

## Install the optional app

Use an existing trusted local OpenCode HTTP endpoint on the same machine and in the same environment as the stdio process. No listener is created by MCP Deck. If there is no suitable endpoint, stay with the native plugin. Keep network settings unchanged.

1. Use the snapshot's `mobile/deck.mjs` with Node 22+ on Linux or WSL, or `mobile/deck.exe` on Windows x64. From a source checkout, `bun run build:mobile` and `bun run build:mobile:windows` emit those files under `vibe/mobile/`. Neither npm archive bundles the app.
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

   An absent or empty `writable` list keeps every server read-only. To permit a change, add only reviewed native server names, for example `["example"]`. Allowed names have 1–128 ASCII letters, digits, hyphens or underscores. `deck` cannot change itself. Approval applies by name; recheck it after changing server definitions. The file is read when the stdio process starts.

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

5. Request `deck_open`. On a compatible client tap **Load servers**, review the directory, filter by name, then choose **Connect** or **Disconnect** and confirm. The host may ask separately. A denied or expired request requires a fresh review. A timeout or failed readback can follow a successful write: refresh before deciding whether to retry. If only text appears, check the host flag, client renderer and UI extension negotiation. If loading fails, check permission, the local API, the exact folder, and the connected `deck` entry.
6. To remove the app, remove its server entry and only its own permission rules, then delete the installed app and private file. Keep shared flags if other apps use them. Plugin installations and saved preferences are independent.

## Trust and verification

The [OpenCode client](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/mcp/client.ts) negotiates `io.modelcontextprotocol/ui` with `text/html;profile=mcp-app` and attaches `ai.opencode/sessionID` to tool calls. Without that extension the server lists only `open` and refuses app calls and resources. With it, `open` returns static text and points to `ui://deck/panel.html`. The UI sends no model messages, connects to no network origins and requests no data until a user action.

Only use a trusted host that enforces [visibility and session permissions](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/tool/mcp.ts). The stdio protocol does not authenticate the caller independently. OpenCode filters `inventory` and `change` out of the model registry and checks the app's calls before forwarding them. Local API credentials can carry broader privileges; isolate them from untrusted clients and workspaces. The service accepts no caller-specified URLs, paths, session IDs or arbitrary methods in tool arguments.

The adapter checks the active session, exact directory and connected app against the pinned endpoint. It returns only directory, server names, normalized statuses, approved actions, a one-use review token and optional verification result. A change consumes the token, checks the session and inventory again within 60 seconds, sends one runtime request, then rereads state. The API has no atomic compare-and-set. Concurrent changes can still intervene. Server names and statuses cannot prove that underlying commands remained unchanged. No automatic retries, OAuth flow, cross-server management or window picker are exposed here.

### Phone verification scope

- Android `android/v0.9.15`: in an isolated JVM harness, compile the official form models, wire serializers and request choice helpers, with platform dependencies stubbed. Feed the location's command list and pending forms from the embedded 2.6.7 host through the Kotlin code. Submit the resulting command and answer JSON through the host's in-memory request handler. Check the visible folder, fixed choices, permission denial, refresh, cancellation, and connection readback against a disposable service. Verify no messages were created.
- Compare the returned labels against the Desktop sidebar with the same server key, display name, session inventory and preferences. Check positions, group names, exact MCP names and indentation, including nested groups, duplicate display names and scoped overrides.
- Registered service: use an isolated OpenCode 2.6.7 CLI service with separate state, no plugin options and no permission overrides. Verify a Desktop rename and invalidate the earlier review. Repeat with two allowed test servers and one read-only sibling. Test parent and individual switches with the Kotlin command and form codecs over the real local API. Confirm live state, unchanged preferences and zero messages. Archive and delete the exact test session on its original host.
- Optional Android app: exercise the Kotlin `McpApp` host page and `McpAppBridge` with offline Chromium, a synthetic host transport and the actual stdio server. Check both languages, 280/320/390 widths, the 480 dp height limit, confirmation and denial.
- iOS `ios/v0.575.12`: source inspection only. Neither a JVM test nor an embedded browser verifies an installed app. For device acceptance, use the command picker and native request area in a disposable session on the intended server. Record app version, directory, live result, permission result and message count. Do not send a plain prompt as a fallback.
