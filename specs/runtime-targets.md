# Optional runtime targets

The optional Desktop surface uses the window protocol below. The OpenCode inventory, session panel, settings, TUI, storage and package exports retain their existing contracts.

## Window protocol v1

The provider supplies an active `<plugin>.mcp-target-v1` contract in the requesting Rune window. Its synchronous `inspect()` returns null outside a user-opened foreground panel. Otherwise it returns `{version: 1, generation, host, services, active, selected}`. The generation is an opaque nonempty string unique to that opening and connection. The public host label is not an address. Each service has a unique opaque string `ref`, a display `name` and optional `group` and `kind`. Only these fields are retained. Both lists contain unique visible references. Missing references, incompatible versions, asynchronous results and invalid or revoked data disable selection. Provider exceptions stay private.

Use the window-local live handle's generation to reject a replacement even when its host and display names match. Never enumerate other providers for a fallback. A provider without enforceable window and foreground scoping is unsupported. The proposed RPC interface below is separate.

The full Desktop plugin provides `opencode-mcp-deck.mcp-picker-v1` with a single `open(providerId)` method. Set the plugin option `sessionPicker: false` to omit this contribution. The dialog shows the provider id, public host and current-session scope. The provider supplies no session title or connection health. Membership in `active` means submitted only. Start from `selected`, keep search, collapse and edits in the dialog, and include hidden descendants in a group change. While visible, check the provider every 750 ms and again on interaction. A changed listing clears the draft. Refresh reloads the same binding; a changed generation requires opening again from the originating panel. Closing drops the draft and stops checks.

### Draft confirmation

Review the complete desired set against submitted additions (`active`), including unchanged and excluded rows. Clear search filters from the review. Disable confirmation for case-insensitive duplicate names, denied writes or invalid snapshots. A declared denial or ineligible entry makes the v1 listing unusable. Recheck the original window dialog, provider revision, generation, host, public catalog, selected and submitted sets at confirmation. An unchanged, authorized review remains valid while its dialog is open. A callback from a previous render has no effect.

Require a positive host write permission at review and confirmation. This check cannot authorize the external session; the provider must separately enforce access on inspection and staging. Revocation clears the preview with recovery instructions. Permission restoration requires fresh consent. If native preferences are unavailable, explain how to reload them and keep manual selection available.

Send only `stage(generation, refs)` for an explicitly confirmed change to the provider draft. Skip an identical selection. Require synchronous true and an immediate matching readback, with the rest of the snapshot unchanged. On rejection, timeout, lost access or a mismatch, suppress raw errors, clear controls and require refresh and new review. Never auto-retry. The executing tab owns final preview, idle checks, confirmation, reload and verification. V1 cannot determine readiness, authentication, built-in conflicts, tool availability or application outcomes. There is no live apply, restart or implicit undo.

### Preset mapping

Settings lists active target contract IDs only; the user must choose a provider explicitly. Do not inspect services while building Settings. Only a provider with its foreground panel already open can supply a target. The session picker also has a Presets action. The source is the already loaded OpenCode preset catalog, labeled with its server, independent of the external target. Never use that source to identify the destination.

Every member, including exclusions and exact name matches, starts unbound. Show a missing-name hint and allow explicit mapping to an approved equivalent. Require a one-to-one selection of target references. Block incomplete or duplicate bindings. Apply enabled and disabled intent to the local draft, preserving unrelated choices. Show the source and destination, then review the entire resulting selection against submitted membership. Back allows editing before a new review. Discard mappings when the preset source, target or panel changes. No mapping or authentication material enters native storage or crosses hosts.

## Product boundary

MCP Deck organizes MCP services, presents their scope and state, and lets a user preview and request changes. It works independently with OpenCode. A runtime adapter may expose another execution context through an explicitly authorized host interface. No particular adapter is required.

| Responsibility | Owner |
| --- | --- |
| Search, grouping, preset intent, change preview, confirmation, progress and recovery UI | MCP Deck |
| Foreground context, session identity, host verification, runtime capabilities, service resolution, execution and authoritative results | Runtime adapter |
| Authentication, credentials, tool permissions and process isolation | Target runtime and host policy |

Keep conversation history, prompts, agent delegation and session lifecycle outside the product. Choosing MCP services cannot enforce a read-only agent or disable built-in tools. Do not forward an OpenCode connection, copy a local command to a remote host or synchronize credentials.

## Interaction goals for the proposed execution protocol

1. Open the native panel as usual for an OpenCode session. An external workspace may request a separate contextual view for its foreground target. Bind it to the requesting window. Never use the underlying native tab or a global last-active session as a substitute. If foreground identity cannot be established, disable external writes.
2. Show runtime, host, session label, scope and freshness above search. Render only services visible to that target. Distinguish managed additions from inherited or unknown tools. Unavailable services retain a reason. Offer refresh and a clear route back. Losing a target clears its controls and pending preview; never silently redirect an action.
3. In the external view, stage individual or subtree selections. Include hidden descendants once. A switch indicates requested membership, with observed status separately labeled. Show the pending count and provide **Review** and **Discard**. Existing native switches still commit immediately.
4. In Settings, preview a preset for an explicitly selected target. Resolve each member against its approved bindings. Show additions, removals, unchanged items, ambiguous or missing entries and whether a reload is required. Block confirmation on unresolved items. Allow editing the selection and previewing again. No implicit partial application.
5. Confirm the exact target and effect. For reload, require explicit consent and an idle target. A busy target must be revisited; never queue an automatic restart. Display per-item outcomes. An accepted request or lazy tool registration does not prove a live connection. On partial failure, refresh actual state and preview remaining differences before retry. Undo also needs a fresh preview.
6. Return to the native context on exit. Discard unconfirmed selections on target changes. A previously confirmed operation stays bound to its original target. Late responses must never redraw or mutate the new target.

Use native typography, controls, keyboard focus and localized text. Support narrow panes and readable long identities. If embedding is unavailable, use a dedicated view only when the originating target remains verifiable. Otherwise leave the native interface unchanged.

## Identity and storage

- Retain native `[serverKey, mcpName]` identities, group trees, saved defaults, preset semantics, folder overrides and synchronization. External targets do not join the Home server inventory or native group sync.
- External rows use the target tuple plus `serviceRef`. Names, paths and matching UUIDs alone never authorize a binding. External grouping may reuse display labels; cross-target presets require an explicit mapping to locally approved services.
- Start with session scope only. No automatic replay, global writes, project overrides or configuration editing for external targets. Keep ephemeral references and previews out of persisted preferences. A future durable mapping requires stable host-scoped identities, opt-in storage, migration tests and a separate specification.

## Adapter protocol v1 (proposed semantics)

Use host-supported plugin RPC with explicit target routing. These operation names describe a draft interface, not existing exports. Bind each request to an authorized caller and window. Discover capabilities before enabling changes. Reject an incompatible version without affecting native functionality.

| Operation | Consumer expectations |
| --- | --- |
| `describe` | Read version, supported operations, activation mode (`live`, `reload`, `unsupported`), revision and target tuple `runtimeId`, `hostId`, `sessionRef`, `generation`. The session reference is opaque; a replacement connection changes generation. |
| `list` | Read scoped `serviceRef`, display name, origin, eligibility and observed state. Unknown remains unknown. Do not request command lines, environment values, headers or credentials. |
| `preview` | Send the target, revision and complete desired set of managed additions. Receive a diff, blockers, activation mode and short-lived `previewId` bound to that selection. No writes or process starts. |
| `apply` | Submit the confirmed preview, target, revision and unique `requestId`. The adapter must recheck authorization, generation, revision, idle requirements and preview validity. Duplicate requests return the original outcome. Read per-item outcomes and the new revision. |
| `changed` | An authorized target and revision invalidate cached state. Re-read before acting. Support explicit refresh without events. No prompts, tool content or secrets in events or diagnostics. |

Treat timeout as unknown outcome. Reconcile before retrying. Stale preview, missing permission, changed generation or busy target requires a new review. Do not infer capabilities from a product name or version string. If trusted discovery, local resolution or caller isolation cannot be demonstrated, keep the affected features disabled.
