# Desktop groups

## Identity and ordering

Each OpenCode server owns an immutable canonical `serverId` (`user.serverId` in `preferences.json`, derived deterministically as `srv:<id>` from `service.json` when available or generated once as `srv:<uuid>` and persisted on first write). Keep this canonical identity separate from OpenCode Desktop's client-local transport keys (`local`, `http://...`, `ssh:<uuid>`): route OpenCode HTTP, RPC and SSE calls by transport key, and store group assignments, server-scoped groups, row order, row anchors and remote folder overrides under the server's canonical `serverId` (falling back to the transport key only for older peers that do not advertise `serverId`).

Preserve the server identity across preference schema downgrades in a private, atomically initialized `server-id` file next to the preferences. Read-only organization requests never initialize it. Match migrations to an explicit transport, a verified service address or a known Desktop binding; never claim an unrelated key by elimination. Keep local folder overrides under the plain directory even after group migration. Merge remote folder overrides by field and MCP name, preferring an existing canonical value only on conflict. Undo restores the logical edit without reverting the migration.

Use the pair `[serverId, mcpName]` to identify a row. Only an exact match assigns an MCP to a custom group. Otherwise place it in its own server group, even if a name-only TUI entry or a matching name on another server exists. Use the canonical server identity for an automatic group, even if two servers or a custom group share its display name. Mark automatic groups with a server badge, hide empty ones, and allow reordering but no deletion.

Migrate legacy client-local keys automatically without data loss: a remote server projects and migrates its own legacy key onto its canonical `serverId` on first canonical sync, and a multi-server Desktop coordinator migrates only the explicitly matched peer's legacy key (`legacyServer`) so offline peers' entries and name-only TUI entries remain untouched. Mobile `/deck` and the `organization` RPC resolve groups from the server's canonical `serverId` when available, so `desktop.presentation` supplies only display label and language and multiple Desktops connecting to the same server cannot clobber its groups.

Keep name-only assignments in the TUI. Never use them to create Desktop or Mobile groups, edit them in Desktop Settings, rewrite them during Desktop edits or promote them to server assignments during sync.

Preserve complete names, paths and row positions across reads, writes and sync. Never truncate a list to a preset number of entries. Custom paths use `/`. Sibling names are case-sensitive. Preserve empty paths independently of assignments. Keep shared custom groups separate from children of `@server/<encoded key>`. A server subtree accepts only its own MCPs. Reject cycles, collisions and moves between shared and server-specific trees before writing anything.

Both Desktop views share sibling order, MCP order, subgroup positions and collapse state in one plugin instance. Filtering or moving visible items must preserve hidden siblings. Put child headings closer to their parent than top-level sections and indent each child subtree as a unit.

In the sidebar and Settings, show the native hand pointer over the entire drag area of each six-dot group and MCP grip. In Settings, use the row grip to move an MCP. Keep **Edit** as the only button on each MCP row.

## Drop targets

| Drag | Destination | Result |
| --- | --- | --- |
| MCP | Custom heading or gap immediately above it | Join that group. A heading edge or gap inserts before its first visible MCP when expanded. |
| MCP | Upper or lower half of an MCP | Insert at the indicated line, above or below. No nesting highlight. |
| MCP | Own server's group or labeled bottom return strip | Return to the server group. |
| Group | Top edge of a heading or gap above it | Place before that sibling at its depth. |
| Group | Middle of another group's heading | Become a child of that group. |
| Group | Between an expanded heading and its first MCP | Insert at the start of the parent's contents. The first row's upper quarter inserts directly before that row, after any existing leading children. |
| Group | Rest of the first MCP or another MCP | Become a child of the row's group immediately below the indicated MCP. Show the parent and insertion line. |
| Group | Bottom strip | Move to the end of the top-level list when permitted. |

Register all drop zones on every render. Preserve each leading position as `@start` in `mcpGroupAfterRow`; other values are scoped row identities. When a row is filtered out, its anchored children remain visible in sibling order if they match. Inserting an MCP on the line immediately above an anchored subgroup leaves that subgroup below the inserted MCP.

## Edits, undo and synchronization

Home uses the local Desktop coordinator's layout across all Home server choices. A peer's layout contains only its own assignments. Keep presets and connection choices on the active server. Sessions still read and edit their own server's preferences.

- Rename and move the entire subtree atomically, including assignments and ordering. Confirm deletion. Deleting a nested group lifts its members and children one level. Deleting a top-level group removes its subtree and returns members to their own server defaults.
- Offer undo for the latest edit in the sidebar for 10 seconds, including a final 0.4-second fade unless reduced motion is requested, and expose multi-step undo in Settings from the server's in-memory history (up to 32 entries). Clear transient sidebar undo on target change. The 2.2-second empty-group notice never displaces undo. Check the expected layout under the write lock. Preserve unrelated settings and reject conflicting edits.
- Group sync is on by default for existing and newly discovered remote servers. Persist opt-outs by server key across restarts, removal and reconnection. On upgrade, keep a previously confirmed peer off if it is absent from the old enabled list. Without a recorded choice or confirmation, use the default. The switch and coordinator must use the same decision, independent of connectivity.
- The local Desktop coordinates shared paths, sibling order and shared positions. Exchange a peer's own assignments, scoped groups, row anchors and order only with that peer. Never sync connection choices, credentials, native definitions or presets as part of group sync.
- Only reconcile snapshots marked as server-scoped. On upgrade, preserve the previous snapshot and establish a fresh baseline by merging explicit layouts. Never infer a deletion from the disappearance of a name-only entry. A deliberate return to the server overrides any configured assignment for that exact row.
- Combine independent edits against the last confirmed layout. Prefer the Desktop edit in a conflict. Carry moves and deletions across reconnects. Preserve local layouts when disabled. Show pending status and errors until the peer confirms the write. Ignore a non-empty baseline when one side is completely empty (no paths, assignments, ordering, anchors or transition history) while the other has groups so a missing or reset file does not wipe the surviving side; deliberate deletions leave transition history and still propagate. Recover from an invalid or incompatible persisted baseline by falling back to a first-sync merge. Keep at most 256 shared path transitions and 32 in-memory undo entries.

After an empty coordinator recovery, invalidate older baselines by a persistent generation, including IDs of disconnected peers. Advance a baseline only after acknowledgement. Serialize merges by canonical identity across aliases, refresh bindings on reconnect, and negotiate legacy fields independently for each receiving endpoint.
