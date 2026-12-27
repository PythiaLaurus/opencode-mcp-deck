# MCP Deck delivery plan

The current release manages OpenCode MCP services independently. See [specifications](specs/README.md) for behavior and acceptance criteria. No release number or external installation is required by this plan.

## Organization metadata contract

MCP Deck does not provide external picker dialogs, mapping screens or settings rows for other runtimes. Instead, the full Desktop package registers a strictly data-only, read-only window contract (`opencode-mcp-deck.mcp-organization-v1`) that exposes the already-loaded group hierarchy and saved presets for the current authorized server. See [optional organization metadata](specs/runtime-targets.md) for the exact API, data boundaries and opt-out (`sessionPicker: false`).

## Stages

| Stage | Deliverable | Exit decision |
| --- | --- | --- |
| 1. Protect existing behavior | Keep fixtures for duplicate names, multi-server Home inventory, routed sessions, group sync, folder overrides, native presets and both TUI entry points. | No storage migration or native UI regression when no external consumer is present. |
| 2. Data-only organization contract | Provide synchronous `sources()` and `read(id, revision)` for the already-loaded current authorized server only, with bounded caching, revision invalidation, defensive copies and `sessionPicker: false` opt-out. | Pass metadata, data-safety, authority, lifecycle and native-isolation checks with zero extra RPCs, timers or external UI. |
| 3. Packaging and host verification | Verify full and no-GUI archives, Desktop compatibility, partial/missing Contracts hosts and clean disable/uninstall behavior. | Run `bun run check` and the applicable checks in `specs/verification.md`. |

For each stage, update the local contract and regression tests together. Keep optional behavior independently disableable without deleting preferences. Changes to terminal support, native editing, global runtime configuration or distribution need separate scope decisions.
