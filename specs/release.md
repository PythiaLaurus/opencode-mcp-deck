# Release procedure

Use this checklist for every MCP Deck release. It governs the decision to publish both variants. Keep release requirements here, test procedures in `specs/verification.md` and the packaging contract in `specs/host.md`.

## During development

Apply the **User-facing content** rule in `specs/README.md` from the first edit onward.

`CHANGELOG.md` records formal releases only. Never add draft entries, pending changes, placeholders or an `Unreleased` heading, even temporarily. Keep development notes in commits or private review records. Leave previous release entries intact.

## 1. Prepare the candidate

- [ ] Choose a new `X.Y.Z` in `package.json` above the last dated release. Check that `vX.Y.Z` and both npm versions are unused. Keep `0.0.1` reserved for no-GUI updates.
- [ ] Once the release scope, version and date are confirmed, write the final entry directly under `# Changelog` as `## [X.Y.Z] - YYYY-MM-DD`. Include only changes shipping in this release. Use the commits since the previous tag to account for every user-visible change.
- [ ] Compare the entry with the changes since the previous tag. Include approved removals, upgrade instructions and known limitations. Check the public documentation for prerequisites, permissions and supported hosts for each variant.
- [ ] Manually review all user-facing changes in every language against the **User-facing content** rule. Include both packages and preview the complete release notes, including generated text. Block publication if any development material appears.
- [ ] Commit the final files and record the full candidate SHA. Review and publish that exact commit on `main`. Any change to the candidate, including the changelog, requires a new review.

The package checks in `bun run check` require dated version headings even during development. Before dispatch, manually verify the first entry against the release scope, version and date. `scripts/release/publish.ts` extracts the matching section for GitHub.

## 2. Verify both packages

- [ ] From a clean checkout, run `bun install --frozen-lockfile`, `bun run check`, `bun run test:coverage`, `bun run test:e2e:gui` and `MCP_DECK_VARIANT=no-gui bun run test:e2e:gui`. Complete the static and applicable contract checks in `specs/verification.md`.
- [ ] Inspect `npm pack --dry-run --json --ignore-scripts`, then run `bun scripts/release/pack.ts <new-directory>` for the reviewed build. Local builds accept npm 11 and 12 pack reports. Record both archive digests.
- [ ] Inspect **each archive**. Require `package/CHANGELOG.md` to match the reviewed file with no `Unreleased` heading. Reject credentials, private identifiers, machine-specific data and unrelated runtime modules. Both packages must share the name `opencode-mcp-deck` and identical server, RPC and TUI files. Verify the product version in the Desktop manifest, TUI and MCP App wherever present.

| npm tag | npm version | Automatic update selector | Desktop GUI |
| --- | --- | --- | --- |
| `latest` | `X.Y.Z` | `@latest` | Directory and export present |
| `no-gui` | `0.0.1-no-gui.X.Y.Z` | `@^0.0.1-no-gui` | Directory and export absent |

- [ ] In an isolated registry with OpenCode 2.6.7, test fresh installs, upgrades with saved preferences, switching variants and removal. Preserve unrelated configuration. Exercise automatic updates across minor and major versions with both builds available and no manual update call. Switch from full to `@no-gui`, update to the next no-GUI build and switch back. At every installed step verify one global entry, the expected selector, server/RPC/TUI behavior and GUI presence.

## 3. Complete live acceptance

Use disposable services and dedicated test sessions. Keep identifiers, logs, screenshots and the review report private. Restore test settings and preserve concurrent work. Even after failure, archive and then delete only dedicated sessions by exact ID on their original host.

- [ ] Compare the candidate against the previous release and current specifications. Exercise existing and new features, entry points, keyboard and pointer controls, saved preferences and upgrades in real TUI and Desktop clients. Manually exercise every new feature. A missing action, indication or way to access a feature blocks release unless the user explicitly requested its removal. Record the request in the review and the change in the changelog.
- [ ] Complete **Live Desktop acceptance** in `specs/verification.md`, including the three-server setup with both package combinations, Home and session filtering, same-name MCPs, layout, sync, recovery and MCP Apps settings.
- [ ] Complete **Model-free mobile access** in `specs/verification.md` and **Phone verification scope** in `specs/mobile.md` for both packages. Record service, simulation and physical Android and iOS results separately. A user-approved device check deferral applies only to that release. Record its scope as unverified and repeat it next time.

### Desktop visual review

Compare the release with the previous tag. Skip visual checks for changes that do not affect the interface. If no surface changed visually, record that conclusion in the review. Otherwise review the affected surfaces, including removed controls, changed interaction states and translated text. Functional checks still apply to all surfaces, including mobile devices.

For each catalog in `gui/locales`, select that language in the real Desktop window. Verify that the language changed. Repeat the checks below at normal and narrow widths, with default and enlarged display scaling:

1. Inspect Home and session settings, sidebar, search and filters, group tree and drag feedback, sync status, connection settings in both scopes, presets and previews, native configuration, dialogs, menus, tooltips, toasts and every new or changed feature.
2. Exercise empty, loading, disabled, hover, focus, error, pending, undo and recovery states. Include long folder paths, group, server and preset names, mixed scripts and same-name MCPs. Check translations, punctuation, variables and missing glyphs.
3. Compare adjacent controls and equivalent components across screens. Check font family, size, weight, line height, text contrast, hierarchy, margins, alignment, whitespace, borders and icon sizes. Verify consistent heading styles and native setting rows. Check wrapping, clipping, overlaps, unintended ellipses, scrolling, accessible actions and movement on hover. Review the overall visual balance in light and dark themes.

Record the candidate SHA, Desktop version, platforms, widths, scaling, themes, per-language results and feature comparisons in the release report. Restore the previous language and display settings. Render fixtures cannot establish the appearance of a real window.

## 4. Authorize and publish through GitHub Actions

- [ ] Stop for any missing, incomplete or failed required check. Fix defects and repeat the review on the new commit. Confirm the reviewed SHA is still the tip of `main`.
- [ ] Launch **Release** (`.github/workflows/release.yml`) on `main`. In `review`, manually enter the full reviewed SHA, `features:pass` and exactly one `<locale>:pass` per catalog for the visual review. Example: `<full SHA> features:pass en:pass zh:pass`. When the comparison confirms no UI changes, replace all locale results with `visual:no-ui-change`. Never generate this declaration from automated results. Preflight validates the declaration, records the reviewer and results in the job summary, and checks the target branch, commit and version.
- [ ] Require all seven source CI checks on that SHA: `check`, both OpenCode generations, headless boundaries and lifecycle contracts, corner font and both packaged variants. See `requiredContexts()` in `scripts/release/guards.ts`. Keep the same pinned npm CLI for the main CI check, publishing and signature verification.
- [ ] Release creates the `vX.Y.Z` tag and final GitHub Release from the checked commit, then dispatches **Publish** (`.github/workflows/publish.yml`) at that tag. Both Publish triggers require successful review and source CI from one Release run for the same commit. Publish checks the build and tag, packs both archives and publishes `no-gui` followed by `latest` with provenance. Never bypass a failed step or publish locally.

## 5. Confirm the public release

- [ ] Confirm the tag resolves to the reviewed SHA. Read the GitHub Release body: verify the shipped highlights, upgrade notes and absence of `Unreleased`. Inspect the tagged changelog and both public archives separately.
- [ ] Require successful Release and Publish runs. For both npm tags, verify version, archive integrity, registry signatures and provenance for the exact repository, tag, commit and Publish run. Release runs `scripts/release/verify.ts`. Compare the downloaded archives with the reviewed digests.
- [ ] Repeat isolated install, upgrade and removal checks with the public packages. Verify the installed entry points, saved preferences and automatic update selectors. Record the SHA, version, workflow runs, package digests, results and any explicitly deferred checks before reporting completion.

## Failure and recovery

- If `main` moves before publication, stop and review the new candidate. Never transfer a declaration to a different SHA.
- If only one archive was published, rerun the **same Publish run** to preserve its provenance identity. For delayed registry data, retry verification without republishing. Complete all remaining checks before declaring success.
- For a conflicting tag, mismatched artifact or published defect, stop and report what is already public. Never force-move a tag or reuse a published version for changed content. Ship corrections through this procedure with a new version.
