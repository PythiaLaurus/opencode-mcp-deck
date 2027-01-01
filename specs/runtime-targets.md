# Optional organization metadata

MCP Deck exposes strictly data-only, read-only organization metadata through two optional surfaces: the Desktop window contract (`opencode-mcp-deck.mcp-organization-v1`) and the `organization` method on the existing `opencode-mcp-deck.preferences` server RPC. MCP Deck does not render external pickers, dialogs, settings rows or mapping UI for other runtimes. The OpenCode inventory, session panel, settings, group sync, presets, mobile, TUI, storage and package exports retain their existing contracts.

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
- **Read-only access.** Because the contract exposes strictly data-only, non-sensitive organization metadata (no credentials, paths, endpoints or connection mutation), read access does not require `Server.CanWrite()` write permission; an explicit authorizer callback remains supported for restricted callers.
- **Groups.** Include only server-qualified `[serverKey, mcpName]` assignments belonging to that exact server, ordered according to `mcpGroupOrder` and the global `mcpRowOrder` array. Exclude peer servers, TUI-only name-only assignments, invalid entries and empty groups. Include each nonempty subtree's heading with its direct assignments only (`members` is `[]` for ancestors that only have descendants; consumers derive subtree membership from paths). Keep shared groups and server-owned `@server/<key>/...` subtrees distinct without exposing `@server` keys: disambiguate a server-owned subtree root only on root collision using a readable localized qualifier (resolving qualifier collisions as well) while preserving descendants.
- **Presets.** Read from the same loaded preferences, preserving preset and member order and including both enabled (`true`) and disabled (`false`) entries.
- **Data safety.** Never expose configuration paths, server addresses, credentials, session IDs, connection states, persistence flags, folder overrides or raw host exceptions.
- **Trust boundary.** The contract is window-local and intended only for trusted plugins in the same Desktop window. Because the host Contracts service does not authenticate callers, the contract makes no caller-authentication claim.

## Cache and revision lifecycle

- Cache at most one entry (the current active source), bounded to the window instance.
- While a background preference reload is in progress for the same target and scope, if a committed snapshot already exists for that exact target and scope, continue serving that stable snapshot (stale-while-revalidate) until the reload commits; if no snapshot exists yet, report `'loading'` and return `null` from `read()`. When a reload completes with identical extracted groups, presets and label for the same target and scope, keep the same `revision`.
- Any change to target, server, scope, extracted content, authority revocation or an `A → B → A` switch invalidates the previous revision and produces a fresh `revision` when ready.

## Server preferences RPC `organization`

When the plugin option `sessionPicker` is not `false`, the server plugin registers one additional read-only method `organization` on the existing `opencode-mcp-deck.preferences` RPC in both package variants. Setting `sessionPicker: false` omits `organization` from the registered RPC methods (and rejects direct invocations) while keeping all native preference methods and events unchanged. No additional RPC definition, package export, manifest capability, UI surface, background process or long-lived cache is added.

### Input

```json
{
  "directory": "/workspace/project",
  "names": ["calendar", "notes"]
}
```

- For session-scoped consumers, send `{"scope":"session","names":["calendar","notes"]}`. This form takes no directory or session identifier. Return the same rows and presets with `defaults: []`. The caller owns session choices. Reject requests that mix the two scopes.
- `directory`: required for directory-scoped requests. An absolute POSIX workspace path (`/`-rooted, at most 4096 characters, without control characters or `.`/`..` path segments). Used strictly as a preference scope key; the handler performs no filesystem access, configuration discovery, or mutation against the caller-supplied path.
- `names`: required array of exact eligible public MCP server names (non-empty strings without control or format characters; duplicates are deduplicated). The handler never performs live MCP discovery or queries remote hosts.

### Version 1 output

Returns a JSON string encoding:

```json
{
  "version": 1,
  "rows": [
    { "path": "Work" },
    { "path": "Work/Docs" },
    { "path": "Work/Docs", "name": "calendar" },
    { "path": "", "name": "notes" }
  ],
  "presets": [
    {
      "name": "Minimal",
      "members": [
        { "name": "calendar", "enabled": true },
        { "name": "notes", "enabled": false }
      ]
    }
  ],
  "defaults": [
    { "name": "calendar", "enabled": true }
  ]
}
```

- **`rows`**: flattened depth-first native order combining group rows (`{ path, collapsed? }`) and service rows (`{ path, name, title? }`).
  - Group rows emit full slash-separated group paths for populated groups only (empty groups are omitted).
  - Service rows emit each requested name once with `path` set to its parent group path, or `""` when ungrouped at the server root. No heading row is emitted for the automatic server root.
  - Ordering reuses Deck's native group and row ordering (`mcpServerGroupOrder`, `mcpRowOrder`, and `mcpGroupAfterRow`, including subgroups anchored at `@start` or immediately after specific direct services; subgroups whose anchor row is absent fall back to sibling order).
  - Server-scoped subtrees (`@server/<key>/...`) belonging to this server are emitted under their relative paths without exposing `@server` or raw server keys; root-name collisions with populated shared groups are disambiguated using a generic `Server` qualifier (and numeric suffix on further collision) while preserving descendants and row anchors.
- **`presets`**: merged user configured defaults and saved presets, filtered strictly to caller-requested `names`, preserving both enabled (`true`) and disabled (`false`) member states. Presets with no matching requested members are omitted.
- **`defaults`**: always empty for session scope. For directory scope, effective remembered MCP choices for this server and `directory` scope, filtered strictly to caller-requested `names` and emitted **only** when effective `persistMcp` is `true` (`[]` when persistence is inactive globally, via plugin option, or via folder override). Resolved from built-ins, plugin options, user defaults, global preferences, and the server-scoped worktree entry (`directory` for `'local'`, `JSON.stringify([server, directory])` for non-local servers), with no cross-server binding or OpenCode session overrides.

### Version negotiation and invalidation

Omit `version` for v1. To request v2, add `"version": 2` to either scope. Older servers can reject the extra field; retry without it only for an unsupported version or input schema. Keep the last valid snapshot during transient failures. Both versions return `presets` and `defaults` as above.

V2 `rows` are in display order. A heading has `{ kind, id, parent, label }`. The kind is `shared`, `server` (the automatic server root) or `serverGroup` (a descendant of that root). A service has `{ kind: "service", parent, name }`. A top-level heading has `parent: null`. Every other parent references a preceding heading. Keep services and headings interleaved. IDs are scoped to this server and stable for the same group path across reads, connection aliases and locale changes. Moving or renaming a path changes its ID. Consumers must use IDs directly and never infer relationships from labels. Use the authorized client's local display label for the generic `Server` heading. Collapse state belongs to the window. Only branches with requested members appear.

Names have no Deck-specific count or character ceiling. Host transport and response size protections still apply. Mixed requests omit blank, control or format-containing names and report their count as `rejected`; entirely invalid nonempty selections fail. No rejected name is echoed. Handler errors use `organization.invalid`, `organization.disabled`, `organization.unavailable` or `organization.internal`. The host may wrap errors or reject a request before dispatch.

Subscribe to `rpc.opencode-mcp-deck.preferences.organizationChanged` for layout, preset and remembered-choice invalidations. The payload is `{}`. Re-read the relevant scope. `groupsChanged` remains the layout sync signal, including a committed migration during `groupLayout`. An ordinary read, rejected edit or preset-only update does not trigger layout sync. Notifications are best effort; read again after reconnect.

### Server identity, isolation and resource budgets

- **Verified server identity.** Project exact assignments onto the server-owned identity as in Mobile inventory. For legacy keys and local versus remote folder selection, use the saved Desktop transport, otherwise the verified current-process loopback service with matching scoped assignments and no local assignments, otherwise `local`. Never use a presentation label as identity. Local folders retain plain directory keys; remote folders merge matching legacy and canonical overrides, with canonical values taking precedence.
- **Strict isolation and privacy.** Includes only server-qualified `[server, name]` assignments for this verified server and only caller-requested `names`. Excludes peer server assignments and worktrees, TUI name-only assignments, empty groups, unrequested MCP names and unrelated presets. Never exposes credentials, raw server keys, `@server` keys, server display labels, hostnames, URLs, local filesystem paths, preference warnings or session overrides in responses or error messages. Reading preferences on a fresh state directory creates no files or lock directories.
- **Stateless and linear budgets.** Allocates no new long-lived cache, timer or background process. Uses linear memory in the number of requested names and populated groups, targeting under 200 ms cold and under 100 ms warm for 1,000 rows.

## Product boundary

| Responsibility | Owner |
| --- | --- |
| Native OpenCode MCP inventory, grouping, presets, sync, settings and read-only organization metadata | MCP Deck |
| External session UI, target discovery, mapping, preview, confirmation, execution and recovery | Consuming runtime |
| Authentication, credentials, tool permissions and process isolation | Target runtime and host policy |

Keep external session UI, target staging, conversation history, prompts and session lifecycle outside MCP Deck.
