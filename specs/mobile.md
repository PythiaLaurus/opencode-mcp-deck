# Mobile access on OpenCode 2.6.7

## Choose a surface

- In a narrow Web or Desktop window that loads the full Rune plugin, tap **MCP Deck** above the session composer when available, or use **More → MCP Deck**. Both open without a model call. The drawer and Settings retain native routing, groups, presets and storage. The no-GUI variant supplies no drawer.
- The optional MCP App is a separate stdio server for clients that display interactive tools. It runs on the OpenCode server machine. The phone needs a compatible renderer and an existing connection to that server. The app works independently of either plugin variant. It only lists, filters and switches individual runtime connections in one local folder. Changes can affect every session in that folder. It never writes configuration or MCP Deck preferences.
- **Android rendering is unverified.** The [2.6.7 flag](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/schema/src/config/flag.ts) describes Desktop. The [native bridge](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/features/mcp-apps/src/bridge.rs) supports sandboxed tool calls. The [WASM implementation](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/desktop/features/mcp-apps/src/web.rs) has empty stubs. A text-only tool result cannot establish that an Android client renders the app.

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

Run `bun run check` including `test/mobile-app.test.ts`. Exercise the packaged stdio transports with and without extension negotiation. In an isolated sandbox verify English and Chinese, long names, narrow widths, search, cancellation, denial, single submission and readback. Keep protocol, browser simulation and actual Android acceptance separate. Device acceptance requires the real client to render the tool, prompt or deny according to host policy, and report the confirmed change against a disposable service.