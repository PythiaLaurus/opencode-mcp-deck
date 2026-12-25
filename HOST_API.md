# Public Host APIs And Remaining Gaps

## Code Mode activity and routing

- The shared operation inspector presents code from a public code input or text from a single exact plain-text output envelope. Concrete full-parameters/response/error JSON actions retain the complete value, including extra fields, attachments, multiple items, null, false and provider metadata. Code/Response/Error tabs preserve independent per-view scroll state, and live elapsed time uses the existing controller clock rather than new requests or polling.

- A bounded lexical reader extracts only literal source references such as `tools.namespace.method` and bracket/optional-chain equivalents. It skips comments and strings and stops conservatively at ambiguous slash/template syntax, private identifiers or unsupported non-ASCII syntax outside strings/comments. Dynamic references and exhausted bounds remain partial/unknown. Labels explicitly say In code: references are not confirmed calls, per-method outcomes or nested-call counts. Each execute run keeps only its own public status/duration.

- Effective configuration documents use the native MCP shape, but a discovered source file may retain the supported legacy `mcp.<server>` form. Routing previews locate that exact source definition (including partial overriding definitions) without migrating it, copying credentials or modifying connection flags. Ambiguous mixed forms and duplicate keys are refused. Desktop routing and other configuration/preset/import previews use native settings sections/rows and code blocks; only layout and semantic metadata are MCP Deck-owned.

- OpenCode 2.x TUI and Desktop use the selected server's public message cache and tool events for `execute` runs. IDs, statuses, input, output/error and timestamps are projected independently of source-reference inspection, without treating an execute run as an MCP call. Reverted messages are excluded. Unknown timing stays unknown; clock ticks do not request snapshots.
- Configured MCP routing comes from ordered public configuration documents, not connection state. Actual per-agent tool availability and a stable nested-call/payload contract are not exposed by the audited client; both remain explicitly unavailable. Generic metadata is not interpreted as undocumented telemetry.
- The audited `experimental.config.update` only updates the shell. `experimental.mcp.add` takes an entire server definition without a source selector; it is not equivalent to changing one routing field. MCP Deck uses the selected server's existing config/file APIs to preview and confirm a precise JSONC `codemode` edit in the highest-precedence defining file. It does not copy server definitions, change permissions, or reconnect/cancel running work. Replace this focused file adapter when a public source-aware routing mutation becomes equivalent.
- Preview/apply rechecks server/session/location identity, configuration precedence and exact file contents. Non-file definitions, unavailable sources, malformed/duplicate JSONC and request/authentication failures are errors, not permission to select a different write path. A server-discovered file may be shared with other projects; no unsupported Global/Project scope is inferred from its basename.
- The audited 1.x SDK does not expose the matching routing/execute contract. Existing MCP connection controls stay available with a Code Mode capability notice; this does not claim that Code Mode cannot exist anywhere in that host line.

The compact Limits reset-time row uses the public Desktop Button and TUI sidebar
interaction controller for keyboard and mouse activation. Desktop 2.2.6 exports
neither a swap icon nor arbitrary Button style/ARIA props, so the native button
contains one small swap SVG, a clipped time label and a screen-reader action hint.
Replace only the SVG when a supported public swap icon becomes available; do not
replace the native button or reach into host DOM. Relative/absolute presentation
is local per quota-window identity and never invokes the quota adapter.

Quota gauge and clock glyphs are also absent from that public icon catalog;
small presentation-only SVGs cover those two symbols until the host exports them.
The provider display name comes from the selected server's public reactive
`data.location.provider.list(location)` cache, with the selected provider ID as
the loading fallback, and does not issue a quota request.

MCP Deck supports stable OpenCode **1.x from 1.19.5** and **2.x from 2.6.0**.
OpenCode Desktop support starts at **2.6.0** because it is the first Rune client
with the Psychoscript GUI plugin contract. The host engine, SDK peers and
development SDK requirements use compatible ranges; the lockfile resolves the
current stable packages for reproducible checks. The required CI checks cover
both endpoints in each line. Published SDK declarations and real-host checks
define the boundary; internal host components are not plugin APIs.

## Approved Desktop Integration Contract

On 2026-12-18 legacy Electron Desktop support was retired. Current Desktop
support uses the Rune/Psychoscript `./gui-experimental` entry (`gui/plugin.toml`
plus CommonJS source loaded directly) available from MCP Deck's OpenCode 2.6+
package; the old `@opencode/plugin/gui` Vite bundle is no longer built or loaded.
The two TUI host lines remain behind explicit adapters. Base loader requirements
are reported in the package metadata; optional behavior is checked at the API
boundary rather than by version.

| Capability | Published Desktop contract | MCP Deck integration constraint |
| --- | --- | --- |
| GUI loading | `./gui-experimental` resolves to `plugin.toml`; CommonJS window half loaded from `gui/init.js` and app half from `gui/app.js` | Load from global server configuration; a CLI-only plugin entry does not enable Desktop. Request only `server-write` and keep the server plugin's historical identity. |
| Group edits | `moveGroup` atomically substitutes subtree paths and ordering. `undoGroup` checks an opaque in-memory token and the expected layout under the preferences lock. | Keep the last 32 undo records in memory and at most 16 shared path transitions in preferences. Exclude server-specific paths and MCP names from the transition list. |
| Group sync | The local app half uses `Servers.List`, targeted `Server.RpcAsync` calls and `Server.OnEvent` to reconcile selected peers. `Store.Value` holds the opt-in list, confirmation time and each peer's last acknowledged layout for three-way comparison. | Each server's preference file remains authoritative for its own data. Restrict each exchange to shared paths and one server key. Check the remote snapshot under the write lock. A remote-only plugin cannot coordinate other servers; resume automatically on Home. |
| Data and requests | `Server.RequestAsync` for MCP status/connect/disconnect and `Server.RpcAsync` for preferences | Resolve the selected session's server and directory on every operation; pass them as request options and reject stale results. |
| Session identity | Host session keys include server identity; location can be unavailable during reconnect | Partition domain state and reject stale actions by server/session/location; never put credentials in cache keys. |
| Layout | Native side panels, host-controlled placement, narrow drawers, panel width | Use native `AddPanel`/`ui.*` containers and host controls; do not invent detached windows. |
| Commands and composer | Native command registry and reactive routed composer/model | Map verified commands explicitly; never emulate GUI actions by fabricating terminal command events. |
| Dialogs and settings | Native dialogs, SettingsPage and settings rows/controls | Share validation and action state, not terminal dialog renderers or focus loops. |
| Local operations | Server RPC on the selected server using the existing private store, lock and reducer | The GUI has no Electron main or arbitrary local filesystem access. Never copy preferences into GUI storage. |
| Remote operations | The selected server's public client and existing plugin RPC | Do not read local project files or use local provider credentials for a remote target. Missing server capabilities remain explicit. |
| Native windows | Rune plugins can contribute panels and dialogs, not detached OS windows | Detached OS windows are outside this delivery. Do not mutate host DOM or use private app internals to simulate support. |

The GUI API is experimental. Browser Web and detached operating-system windows
are not verified targets in this cycle. Shared headless models and presentation
code must remain independent of the retired Electron runtime.

Verification packs the npm-style tarball and runs the packaged plugin in isolated
OpenCode 2.6.x servers: `/api/plugin/gui` must resolve the Rune manifest from the
packed `gui/` folder and the preferences RPC must read and write the isolated
private store. The packaged Desktop matrix keeps the two stable required-check
context names while both entries execute this manifest/RPC smoke. Legacy Electron
capture/AT-SPI/CDP fixtures and the Vite GUI build are removed. Native
macOS/Windows, browser Web and multiple live Desktop windows are not claimed as
verified targets. The unminified TUI remains limited to 360,000 bytes.

Native Settings temporarily has no mounted session and may have no active tab.
MCP Deck retains only a previously observed public session reference still
confirmed by the public tab list, server and location; Home, closing that tab or
changing its target clears it. Settings/profile operations use that reference's
live client/cache rather than substituting the sidecar.

Private favorites, trust, presets, account bindings and reset attempts remain in
the established filesystem preferences store/lock via typed main IPC. Native GUI
storage holds presentation only. Explicit Reload flushes writes, refreshes private
preferences and selected-server configured defaults, and clears temporary layout
overrides. Project profiles use the selected server RPC with exact file previews
and stale-file checks; workspace-placed filesystems are rejected until the public
server contract provides a verified placement-aware atomic write operation.

GUI permission actions open native Settings. No supported Desktop startup/Home
interception or LSP status contract was found; those terminal capabilities are not
simulated. Revisit the gaps when equivalent public APIs become available. Changelog
browsing is independent of the one-time version claim used by startup notes.

On narrow Desktop windows, MCP Deck uses **More → MCP Deck**, the host's
native drawer. The floating view redocks when the viewport becomes narrow.
Desktop 2.2.6 keeps drawer opening in its own mobile navigation; MCP Deck does
not click or move host elements to force it open. Revisit automatic drawer
opening when the public layout API exposes that operation.

GUI forms use `ctx.ui.Switch`, `TextInput`, `Select`, `Button` and the native
Settings rows rather than importing or bundling `@opencode/ui`. Desktop 2.2.6's
public UI facade has no multiline input, progress bar, disclosure row, or bookmark
icon. Those focused semantic controls remain plugin-owned, using the host theme's
surface, text, focus and elevation tokens. Remove these fallbacks when equivalent
public controls preserve their multiline, expanded/selected and progress semantics.

Reset-credit cards are semantic list-item layouts with host-themed borders; the
public facade has no generic card component. Their actions, detail disclosure and
icons use public `Ui.Button` and `Ui.Icon`. Expiry progress keeps the existing
provider-timestamp model and accessible progress semantics rather than implying
that a missing date means unlimited credit lifetime.

Desktop model and reasoning-effort selection belongs to the native chat controls.
MCP Deck does not duplicate these selectors in its sidebar. Limits continue to
follow the host's reactive selected model; the TUI retains its model/variant controls.

The public UI facade also has no sortable list or tab component. Accessible
ordering and selection retain focused wrappers, with native controls wherever
their public props preserve the required semantics. `Ui.MenuItem` is not a generic
list row: the host requires it to render inside a menu. Section disclosure keeps
`aria-expanded` on its semantic button and uses a native icon with fixed geometry.
Revisit these wrappers when the host exposes equivalent accessible components.

Desktop's Extensions page does have native pill tabs: the packaged 2.2.6 renderer
uses its internal Tabs root, List, Trigger and Content components. They are not
exported by the plugin UI facade. MCP Deck therefore composes its category
navigation from public small neutral/ghost-muted Buttons, matching its Todo filters,
without importing the private Tabs module or copying the host DOM. Settings panels
mount on first visit and remain hidden rather than unmounting on category changes,
preserving drafts. Settings search passes the public `SettingsPage.render.target`
through to reveal the Behavior category for the registered entries. Replace this
wrapper when public tabs support selection, keyboard navigation and retained panels.

The native Todo popover has no public content slot. Composer pill contributions
are adjacent pills, not extensions of native Todo, so MCP Deck cannot add search
or tabs there through Desktop 2.2.6's public API. Its read-only Todo rows follow
the native `todo-pill.tsx`/`todo-pill.css` geometry, status colors and completed or
cancelled strikethrough. `TodoGlyph` is private; remove the focused SVG fallback
when an equivalent public Todo/status component is available.

Native package installation provides no byte totals or intermediate transfer
events. Main IPC publishes the actual active stage to Desktop windows; the owned
snapshot installer optionally streams bounded stage records to TUI. Neither path
fabricates transfer percentages or bypasses confirmation and source guards.

The isolated Desktop 2.2.6 host also has a native dialog-context defect: opening
its command palette after a plugin dialog in a session can fail with
`Command context must be used within a context provider`. The same minimal
fixture reproduces this with MCP Deck disabled; Home does not reproduce it.
MCP Deck does not patch host contexts. Interaction smokes keep this native-only
probe separate and exercise subsequent plugin commands through the public
`commands.run` API. Recheck this limitation on the next audited Desktop target.

Sources: [GUI plugins](https://opencode.ai/docs/build/plugins/gui),
[TUI plugins](https://opencode.ai/docs/build/plugins/cli),
[RPC](https://opencode.ai/docs/build/plugins/rpc), and the published
`@opencode/plugin@2.2.6` declaration archive, audited on 2026-11-10.

## Host-Owned Services

### Dependency audit limits

The candidate's frozen install and peer graph pass, but its security audit is
not clean. The supported 1.x plugin pins an older Effect beta and Zod; its Effect
graph also carries TOML denial-of-service advisories. The supported 2.x utility
package pins Glob and Minimatch versions with denial-of-service advisories.
MCP Deck does not force incompatible transitive-major overrides or suppress the
audit. Removal depends on compatible upstream fixes in the supported host graph;
review these advisories again before publication.

### Selected-server quota services

Desktop Codex reads and reset submissions run behind typed main-process IPC,
only for the host-verified `sameMachine` sidecar. Main rechecks the session
directory, live client, active connection and private account binding; it never
returns credentials or provider headers to the renderer. Remote sessions use
their selected server's quota RPC and never borrow the Desktop's local account.
Public session and quota-event locations expose only a directory, not a workspace
ID. Workspace requests retain explicit location guards, and quota observations
without sufficient workspace identity do not trigger an automatic read.

The ordinary Codex bucket is account-scoped even when `normalModelSlug` is null.
Missing reset-credit details do not erase the provider's available count. Reset
submission requires a separate confirmation and an authoritative persisted
attempt; uncertain retries retain its idempotency key. No credit is spent during
review, refresh or account linking.

| Capability | OpenCode 1.x (from 1.19.5) | OpenCode 2.x (from 2.6.0) |
| --- | --- | --- |
| Todo | Supported host Todo source/events | Public message cache, completed `todowrite` and revert boundary |
| Skills | Host discovery and prompt insertion | Native Skill cache and `experimental.session.skill` with exact ID |
| MCP | Host status and connection API | Native cache, sync/invalidate and `experimental.mcp.connect/disconnect` |
| Subagents | Supported child/status API and events | Native session cache/status, execution start time and typed execution events |
| Commands | Public keymap | Public owned layers, targets, priorities, modes, discovery and dispatch |
| Dialogs/toasts | Public dialog components and mounting | Public show/prompt/confirm/set/clear and toast |
| Model/variant | Saved session model and host pickers | Reactive prompt model, variant API and host pickers |
| Provider usage | Codex's documented external protocol | Public Console/Go usage first; documented external sources outside coverage |
| Package updates | Public plugin manager | Public plugin manager |

## Focused MCP Deck Implementations

Each row records a missing capability, rather than a request failure that would
justify bypassing a native API.

| Implementation | Missing equivalent / preserved semantics | Removal condition |
| --- | --- | --- |
| Shared private preferences and atomic lock | A common 1.x/2.x store with existing data, Global/Worktree overrides, portable-default precedence and user-wide pins/groups/trust. The 2.x host store is per-channel/plugin, not this cross-host contract. No mirrored store is created. | A public shared store and supported migration preserving scopes and concurrency. |
| Nested dialog frames | The host has one active dialog, not the preceding frame's query, selection, scroll and unsaved draft. OpenCode 1 prompts and standalone confirmations delegate to native APIs. The 2.x promise prompt replaces its owner and loses MCP Deck's return callback, reproduced in the real toolbar-text smoke; MCP Deck-owned nested one-line prompts use a focused Shared editor. | Native nested frames and prompt ownership/dismissal semantics with equivalent restore and stale-target behavior. |
| About service port and manual release history | MCP Deck-specific metadata/update state must be shared between footer, shortcuts and deferred Settings. The shipped changelog is read separately from the first-launch claim; no second updater or preference mirror is created. Nested update confirmations stay in the existing frame stack. | Public host facilities preserving MCP Deck release identity, changelog browsing and nested return state. |
| Bug-report transport and external browser launch | Neither supported public TUI contract provides GitHub issue creation or an external browser opener. Direct sending uses the user's authenticated `gh` without reading credential files; a `type: Bug` repository form handles browser reports. Bounded argv-based OS launch has a visible link/clipboard fallback on remote or headless hosts. | Equivalent public host issue/browser APIs preserving authentication ownership, editable draft, real issue type and confirmation semantics. |
| Literal Ctrl+, hook on 2.x | Public plugin bindings are strings; the comma expander splits literal commas into alternatives. The named parser does not normalize `comma` to the actual comma event. Dispatch still uses the native command API. | A documented literal-comma binding passing the real Settings smoke. |
| Subagent child discovery | Published TUI Data caches sessions but has no complete children-sync operation. Initial/manual/reconnect discovery uses the public paginated API and syncs unknown IDs into the host cache. | A complete children-sync/query on the supplied public Data interface. |
| Subagent observation history and retry details | Native status, `SessionInfo.time.busy` and cached retry data are used first. Valid current-execution start times give exact active durations without a pre-observation marker; missing/invalid timing keeps the observed fallback. Recent runs, errors and unloaded-child retry details remain observation history. The prior execution's `idle`/`outcome` never completes a currently running execution. | Equivalent public observed-run/retry history without loading every transcript. |
| Read-only Todo projection | Native completed tool calls and revert are public; the host's `sessionTodos` helper is not exported. No direct CRUD/priority API exists. | A public equivalent projection; editing also requires an explicitly selected interaction and supported API. |
| Native MCP configuration editing | OpenCode exposes ordered configuration sources through `GET /api/config`, but no source-aware MCP field patch API. Desktop sends sanitized source descriptors to the selected server's RPC. The server previews and applies JSONC edits to editable fields on an existing server in its highest-precedence defining file, preserving comments, formatting, credentials and unrelated fields. Duplicate or ambiguous definitions, invalid JSONC, stale session/location, changed preview precedence/fields and changed files are refused before writing. The direct server file write has no CAS, so readback verification and preview tokens are safeguards rather than an atomic transaction. | A public source-aware MCP configuration mutation API with conditional writes preserving source precedence and JSONC. |
| Native Todo enablement | `config.get` exposes ordered sources, but `experimental.config.update` supports only shell. The setup feature previews and confirms a JSONC leaf edit in an existing discovered source through public server file APIs. File reads are location-confined, so selected-file IO is routed to its server-side parent; the original session/location remains the stale-target guard. Reads immediately before writes reject changed previews, and readback verifies the file and effective flag. The public write API has no CAS, so this is not an atomic transaction against concurrent external writers; uncertain outcomes require Refresh before retry. No model, shell or Todo event is used. | A public Todo config patch API preserving source precedence, unrelated JSONC content and conditional-write semantics. |
| Console/Go request lifecycle and projection | `client.experimental.usage.limits` is public, but the internal usage cache and budget selectors are not in published Plugin Context. Workspace IDs are not provider account IDs. | Equivalent public cache and selector on the plugin interface. |
| External quotas / reset credits | Console/Go is not a universal provider API and has no Codex reset-credit consume operation. Sources stay documented, account-bound and portable. Native auth/request errors never enable a bypass reader. | Host APIs matching provider/account/units/resets and idempotent consume semantics. |
| Pinned-file snapshot installer | Native package updates do not implement the recognized versioned wrapper/staging layout. Preserve installation source and scope. | A public atomic file-snapshot update API with equivalent verification. |
| Exact npm revision updates | Native `plugin.check`/`plugin.update` skip exact revisions. After a successful native check, query the public npm latest record; confirmed updates replace only the owning JSONC string, retaining options and scope. TUI uses its global `cli.json` first; server-owned entries use public server file APIs. Reject ambiguous owners, changed files, clients and locations. Server writes have no CAS: preflight checks and readback are safeguards, not an atomic transaction. A changed pin is prepared configuration, not evidence that the new runtime is loaded. | A native exact-revision update API preserving source, options, scope and stale-target protection. |
| Corner masks and product UI | Multiline shape, three-cell controls, filters, groups, presets and pins are product features. Paint hooks only draw; scroll restoration runs outside paint. | Equivalent public primitives preserving geometry, behavior and fallback mode. |

## Unavailable Features

- OpenCode 2.2 publishes no LSP source, restart operation or diagnostic counters
  to TUI plugins. The 1.x status source remains available.
- The 2.x title is host-owned; no public fixed-title/date visibility slot exists.
- The 1.19.5 TUI API lacks a prompt-model accessor before submission.
- GUI, image-generation and instructions-entry APIs do not reactivate retired
  Todo guidance or unrelated features.

## Verification And Runtime

MCP catalog access, connection changes, Todo projection, effective Todo
configuration and configuration editing are separate capabilities. Their adapters
test the relevant public methods on the active target. A readable catalog stays
available without connection mutations; an unavailable Todo cache does not look
like an empty list. A server that exposes read-only Todo configuration keeps
working but does not offer Enable Todo. Changes in route, connection, feature
enablement or permissions are not inferred from the version string.

Both current hosts have isolated real-host checks. Historical installer fixtures
exercise migration only; they do not extend the supported host matrix.
The published 2.2.6 TUI declarations are identical to 2.2.5. OpenTUI 0.8 retains
the drawing-only paint-hook contract; renderer tests,
nested dialogs and frame-level typing probes run against the updated runtime.
Development uses Bun 1.4.5 and OpenTUI 0.9, leaving Solid/OpenTUI external so the
host owns its runtime. The 1.x host ships older runtime modules; its actual smoke
must pass rather than injecting the development modules into it.

OpenTUI 0.8 supports Node >=26.4.0 or Bun >=1.3.14. The updater verifies a staged
target with an available compatible runtime before switching a recognized local
wrapper. A lazy root import succeeding under an older Node does not prove full
renderer/FFI support. CI and package verification use Node 26.13.1.

### Deliberate Compatibility Pins

- `web-tree-sitter` stays at **0.25.10**, the exact peer required by OpenTUI
  0.9. Upgrade it when the supported host runtime publishes a compatible peer
  contract; the independent 0.27 line is not a compatible substitution.
- `typescript` is **6.0.3**, selected to match the complete published
  `@st1ggy/linter-config` **10.0.0** preset. SonarJS and typescript-eslint JS
  plugins remain enabled without the former TS7 projection or override.
  [Lint coverage](LINT_COVERAGE.md) records the current setup and historical exclusions.
- Oxlint **1.90.0**, Oxfmt **0.75.0** and oxlint-tsgolint **7.0.2005** match the
  preset's exact peer versions. Advance them when the preset supports newer engines.
- OpenTUI's transitive `bun-ffi-structs` **0.3.1** declares the outdated compiler
  peer `typescript: ^5`. A root-only Bun metadata patch expands it to `^5 || ^6`;
  no runtime bytes or declarations change. Strict declaration compilation with
  library checks enabled, packing regressions and the resolved compiler graph
  verify the selected TS6 use. Remove the patch when upstream accepts TS6.
  Bun patches apply only in this repository, not transitively in consumer projects
  or the separately generated snapshot runtime manifest. Those installations may
  still report the upstream peer warning; this is not an upstream fix.
- Bun remains pinned at **1.4.5**. Direct dependencies
  otherwise use their latest compatible stable releases; transitive updates stay
  within upstream ranges. Runtime peers remain host-owned and are not bundled.
