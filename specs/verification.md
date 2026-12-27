# Verification

Run `bun run check` for the build, core and GUI tests, type checks, lint, bundle size and formatting. For packaging or host changes, inspect `npm pack --dry-run --json --ignore-scripts` and exercise the installed entry points. `bun run test:e2e:gui` checks the full archive in an isolated OpenCode server. Run `MCP_DECK_VARIANT=no-gui bun run test:e2e:gui` to verify the same MCP RPCs without a GUI manifest.

Check both npm tags in an isolated registry with OpenCode 2.6.7. Test `@^0.0.1-no-gui` across minor and major upgrades with a full build available and no manual update call. Reject a stable `0.0.1` release or changes to the reserved prefix. Switch from the full package to `@no-gui`, update to the next no-GUI build, and switch back. Verify a single global entry after each step, the active server/RPC/TUI features and the expected GUI presence. Publish both archives from one Git tag. Verify each npm tag, version, digest, signatures and provenance against that Git tag and Publish run. If only one archive published, retry the same Publish run to preserve its identity.

Run all required CI checks on the exact main commit before publishing. Use the same pinned npm version for the main CI check, publishing and signature verification. Accept both npm 11 and 12 pack reports from local builds. Publish the checked commit without changing the source tree. Reject either archive if it contains unrelated runtime modules.

## Model-free mobile access

Package unreleased changes under a product version newer than the last dated changelog entry. Verify the same product version in the Desktop manifest, TUI, and MCP App, including the no-GUI build.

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

## Required review before every release

Use the exact candidate commit. Compare the previous release and current specifications against the candidate. Exercise existing and new features, entry points, keyboard and pointer controls, saved preferences and upgrades in the TUI and Desktop. Check both variants and the live multi-server cases above. A missing action, indication or way to access a feature blocks release unless the user explicitly requested its removal. Record the request and change in the review and changelog.

For each catalog in `gui/locales`, select that language in the real Desktop window. Verify that the language changed. Repeat the checks below at normal and narrow widths, with default and enlarged display scaling:

1. Inspect Home and session settings, sidebar, search and filters, group tree and drag feedback, sync status, connection settings in both scopes, presets and previews, native configuration, dialogs, menus, tooltips, toasts and every new or changed feature.
2. Exercise empty, loading, disabled, hover, focus, error, pending, undo and recovery states. Include long folder paths, group, server and preset names, mixed scripts and same-name MCPs. Check translations, punctuation, variables and missing glyphs.
3. Compare adjacent controls and equivalent components across screens. Check font family, size, weight, line height, text contrast, hierarchy, margins, alignment, whitespace, borders and icon sizes. Verify consistent heading styles and native setting rows. Check wrapping, clipping, overlaps, unintended ellipses, scrolling, accessible actions and movement on hover. Review the overall visual balance in light and dark themes.
4. Record the candidate SHA, Desktop version, platforms, widths, scaling, themes, per-language results and feature comparisons in the release report. Restore the previous language and display settings. Fix defects and repeat on the new commit. Block release for unavailable, incomplete or failed checks. Render fixtures cannot establish the appearance of a real window.

Only after this review, enter the full reviewed SHA followed by `features:pass` and one `<locale>:pass` for every catalog in the Release workflow's `review` input. The current format is `<full SHA> features:pass en:pass zh:pass`. This is a manual declaration. Never generate it from test outcomes. Release records the reviewer and results in its job summary. Both npm Publish triggers verify that one Release run for this commit passed review and source CI.

## Optional organization contract acceptance

Keep the native-only baseline in `test/gui/rune-runtime.test.ts` (three Home sources, a routed folder, synchronized case-sensitive groups, overrides and presets). Exercise both packaged terminal mounts in `test/plugin-smoke.test.tsx` and `test/plugin-v2.test.tsx` without a window service. No external UI, new preference keys or startup writes are required.

Run `bun test --conditions browser test/gui/organization.test.ts test/gui/rune-render.test.ts` to verify the [organization window contract](runtime-targets.md):

- Exact synchronous shapes for `sources()` and `read(id, revision)` with no extra methods or fields, defensive copying and zero extra RPC calls or timers.
- Data safety: opaque window-local source IDs, safe display labels, server-scoped group filtering (excluding peers, TUI-only entries, empty groups and `@server` keys), ordered presets with exclusions and zero leakage of paths, addresses, secrets or session IDs.
- Authority and lifecycle: `Server.CanWrite() === true` enforced on both reads, revocation and restoration invalidating prior revisions, identical background reload preserving revision, target/scope/content changes and `A → B → A` transitions issuing fresh revisions, opt-out via `sessionPicker: false`, and graceful handling of missing or partial host services.
- Native isolation: Settings and panel render with no external picker dialogs, rows or callbacks.

In isolated Desktop profiles, verify `sessionPicker: false` omits the contract while native Home, session panel, Settings, group sync, presets and TUI remain unchanged.
