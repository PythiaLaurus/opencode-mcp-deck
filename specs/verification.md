# Verification

Run `bun run check` for the build, core and GUI tests, type checks, lint, bundle size and formatting. For packaging or host changes, inspect `npm pack --dry-run --json --ignore-scripts` and exercise the installed entry points. `bun run test:e2e:gui` checks the full archive in an isolated OpenCode server. Run `MCP_DECK_VARIANT=no-gui bun run test:e2e:gui` to verify the same MCP RPCs without a GUI manifest.

For release preparation, package and upgrade checks, required live review, publication and recovery, follow `specs/release.md`.

## Model-free mobile access

Verify the same product version in the Desktop manifest, TUI, and MCP App, including the no-GUI build.

Compare the Desktop panel, Settings and window registrations with the pre-mobile GUI. Follow the [mobile verification steps](mobile.md#phone-verification-scope). Check the MCP App and local launch path in both variants with MCP Apps on, then check refusal with it off. Use only dedicated test sessions and disposable MCPs. Archive and delete each test session on the same host by exact ID.

## Static checks

`bun run test:gui` checks Desktop message use in the source, including conditional branches, known message tables, static RPC errors, placeholders and untranslated labels. Render tests exercise the shipped catalogs, including folder overrides, preset matches, the remote-only notice and recovery. `bun run check` runs these checks before publishing. Package tests retain the public MCP methods and events in both archives.

Use the project TypeScript compiler and the shared Oxlint and Oxfmt presets. Keep TUI JSX separate from HTML accessibility rules. Document narrow exceptions alongside their configuration in `oxlint.config.ts`. Run `bun run test:coverage` to check coverage for both surfaces. Record compiler or preset changes against the actual checks in `package.json` and CI.

## Live Desktop acceptance

For **MCP Apps (Experimental)**, compare the list with Desktop’s **Servers** page from Home and from both local and remote sessions. Keep the group filter on the current server and check that all server rows remain and have no reload action. On isolated servers, change a different server’s switch, verify the flags on all servers and restore the original value.

Manually check each new Desktop feature in a live window. Automated fixtures can supply all servers even when the real host exposes only one. Record the active Home server, selected filter, expected identities and observed counts.

1. Build once and run `bun scripts/release/pack.ts <new-directory>`. Test the full package locally with the no-GUI package on two remote servers. Check the GUI origin, identical server/RPC/TUI files and the same package name with distinct versions. Include an MCP with the same name on all three. Test new installs, upgrades and switching tags. Repeat with the full package everywhere to check the Desktop compatibility fallback.
2. Select each server on Home in turn. Open Settings → MCP Deck without a session. With an empty query and All servers selected, the same three identities must appear each time. Check both the filter options and the actual rows. Expand and collapse groups and check counts beside names.
3. Filter to one server and search. Leave both filters set, switch Home servers using the project picker, and reopen Settings. Check for an empty query and All servers, including when the server list itself did not change. Check the same-name rows independently. Open Edit and verify the selected source. Do not save a real configuration change for this check.
4. Open a remote session. Confirm the panel shows only that folder. Open Settings, verify the current-server filter and select All servers. Return Home and check that session filtering has not narrowed the global inventory.
5. For layout changes, exercise both surfaces and each affected target in `groups.md`. Verify persistence, nesting, empty groups, case distinctions, invalid drops, undo and a filtered subtree switch. Compare undo coordinates before and after the notice disappears.
6. With sync enabled, verify propagation, undo, a disconnected peer and reconnection. Check that independent edits and unrelated settings survive. Confirm success on both peers.

If Desktop restricts the active plugin, verify the single-server disclosure, remote editing target and recovery after selecting a local project. Record the restricted full-package results separately. A restricted list with no-GUI peers fails acceptance. A package smoke test or a fixture with three servers cannot establish that Desktop loaded the local GUI.

Use disposable fixtures for destructive tests. Restore test-only changes, filters and the original session. Preserve concurrent user edits and the original service environment. Report any skipped checks and concrete blockers.

## Optional organization contract acceptance

Keep the native-only baseline in `test/gui/rune-runtime.test.ts` (three Home sources, a routed folder, synchronized case-sensitive groups, overrides and presets). Exercise both packaged terminal mounts in `test/plugin-smoke.test.tsx` and `test/plugin-v2.test.tsx` without a window service. No external UI, new preference keys or startup writes are required.

Run `bun test --conditions browser test/gui/organization.test.ts test/gui/rune-render.test.ts` to verify the [organization window contract](runtime-targets.md):

- Exact synchronous shapes for `sources()` and `read(id, revision)` with no extra methods or fields, defensive copying and zero extra RPC calls or timers.
- Data safety: opaque window-local source IDs, safe display labels, server-scoped group filtering (excluding peers, TUI-only entries, empty groups and `@server` keys), ordered presets with exclusions and zero leakage of paths, addresses, secrets or session IDs.
- Authority and lifecycle: `Server.CanWrite() === true` enforced on both reads, revocation and restoration invalidating prior revisions, identical background reload preserving revision, target/scope/content changes and `A → B → A` transitions issuing fresh revisions, opt-out via `sessionPicker: false`, and graceful handling of missing or partial host services.
- Native isolation: Settings and panel render with no external picker dialogs, rows or callbacks.

In isolated Desktop profiles, verify `sessionPicker: false` omits the contract while native Home, session panel, Settings, group sync, presets and TUI remain unchanged.
