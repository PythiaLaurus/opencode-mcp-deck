# Optional organization metadata

The optional Desktop surface exposes a strictly data-only, read-only window contract (`opencode-mcp-deck.mcp-organization-v1`). MCP Deck does not render external pickers, dialogs, settings rows or mapping UI for other runtimes. The OpenCode inventory, session panel, settings, group sync, presets, mobile, TUI, storage and package exports retain their existing contracts.

## Window contract `mcp-organization-v1`

When the plugin option `sessionPicker` is not `false`, the full Desktop window entry registers `${ctx.id}.mcp-organization-v1` via `Contracts.Provide` with exactly two synchronous methods: `sources` and `read`. Setting `sessionPicker: false` omits this registration completely. No additional manifest capability, RPC export or background timer is added.

### `sources()`

Returns `{ version: 1, status, sources }`:

- `status` is one of `'ready'`, `'loading'`, `'unavailable'` or `'denied'`.
- When `status !== 'ready'`, `sources` is always `[]`.
- When `status === 'ready'`, `sources` contains a single entry `[{ id, label, revision }]` representing the already-loaded current authorized server:
  - `id`: an opaque window-instance string identifier (using a per-window nonce and sequence to avoid cross-window collisions, not authentication), never an address, URL, file path, server key or session ID.
  - `label`: the server's safe display label (falling back to a generic localized label whenever the raw name is empty or looks like a URL, host, IP address, path or server key).
  - `revision`: an opaque window-instance string identifying the committed snapshot for this source.

### `read(id, revision)`

Returns `null` if arguments are invalid, authority is denied, state is loading or unavailable, no source was issued by the last `sources()` call, or `id` / `revision` no longer match both the last issued `sources()` entry and the current committed snapshot. `read()` never issues a source or revision. Otherwise returns a defensive copy:

```json
{
  "version": 1,
  "id": "src-1",
  "revision": "rev-1",
  "groups": [
    { "path": "Work/Docs", "members": ["calendar", "notes"] }
  ],
  "presets": [
    {
      "name": "Minimal",
      "members": [
        { "name": "calendar", "enabled": true },
        { "name": "notes", "enabled": false }
      ]
    }
  ]
}
```

No other methods or fields are returned. Mutating any returned object or array cannot affect cached state or subsequent reads.

## Authority, scope and data boundaries

- **Current already-loaded server only.** Only the already-loaded server for the active context (routed session server, or current Home server when no session is active) is supported by design. Visibility is verified against `Servers.List()` and live target/Home state. Reading the contract never switches servers, queries remote hosts, enumerates other configurations or writes preferences.
- **Policy check on every read.** Both `sources()` and `read(id, revision)` require `Server.CanWrite() === true`. Revoking write access immediately yields `status: 'denied'` / `null` and invalidates the prior revision so restoring access requires a fresh `sources()` read.
- **Groups.** Include only server-qualified `[serverKey, mcpName]` assignments belonging to that exact server, ordered according to `mcpGroupOrder` and the global `mcpRowOrder` array. Exclude peer servers, TUI-only name-only assignments, invalid entries and empty groups. Include each nonempty subtree's heading with its direct assignments only (`members` is `[]` for ancestors that only have descendants; consumers derive subtree membership from paths). Keep shared groups and server-owned `@server/<key>/...` subtrees distinct without exposing `@server` keys: disambiguate a server-owned subtree root only on root collision using a readable localized qualifier (resolving qualifier collisions as well) while preserving descendants.
- **Presets.** Read from the same loaded preferences, preserving preset and member order and including both enabled (`true`) and disabled (`false`) entries.
- **Data safety.** Never expose configuration paths, server addresses, credentials, session IDs, connection states, persistence flags, folder overrides or raw host exceptions.
- **Trust boundary.** The contract is window-local and intended only for trusted plugins in the same Desktop window. Because the host Contracts service does not authenticate callers, the contract makes no caller-authentication claim.

## Cache and revision lifecycle

- Cache at most one entry (the current active source), bounded to the window instance.
- While a background preference reload is in progress for the same target and scope, `sources()` reports `'loading'` and `read()` returns `null`. If the reload completes with identical extracted groups, presets and label for the same target and scope, `sources()` returns `'ready'` with the same `revision`.
- Any change to target, server, scope, extracted content, authority revocation or an `A → B → A` switch invalidates the previous revision and produces a fresh `revision` when ready.

## Product boundary

| Responsibility | Owner |
| --- | --- |
| Native OpenCode MCP inventory, grouping, presets, sync, settings and read-only organization snapshot | MCP Deck |
| External session UI, target discovery, mapping, preview, confirmation, execution and recovery | Consuming runtime |
| Authentication, credentials, tool permissions and process isolation | Target runtime and host policy |

Keep external session UI, target staging, conversation history, prompts and session lifecycle outside MCP Deck.
