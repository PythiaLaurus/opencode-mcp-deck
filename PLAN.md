# MCP Deck delivery plan

The current release manages OpenCode MCP services independently. See [specifications](specs/README.md) for behavior and acceptance criteria. No release number or external installation is required by this plan.

The local Desktop implementation covers stages 1–3, draft confirmation and readback in stage 4, and explicit in-memory preset mapping in stage 5. The [window protocol](specs/runtime-targets.md) ends at the executing tab's pending selection. That tab owns final preview, confirmation and idle reload.

## Verified execution boundary

On Windows Desktop 2.6.7, an isolated two-plugin test of the full archive built at `29113e2` used a dedicated Ubuntu session and a temporary stdio diagnostic service. The executing tab confirmed two idle reloads: attach, then clear. Each returned a fresh connection in the ready state. The session identity, directory, list entry and all 18 history events matched the baseline. The submitted set went from empty to one service and back to empty. The previous selection remained available, and closing the tab prompted for the unsent draft. No model prompt was sent.

This verifies the handoff and the executing tab's reload path. Service initialization and tool calls were not observable through the window contract. Direct application, live changes and per-tool results still require separate authorization, support and acceptance tests.

## Stages

| Stage | Deliverable | Exit decision |
| --- | --- | --- |
| 1. Protect existing behavior | Add fixtures for duplicate names, multi-server Home inventory, routed sessions, group sync, folder overrides and both TUI entry points. | No storage migration or UI change when no adapter is present. |
| 2. Read-only target prototype | Use a synthetic adapter to test host RPC discovery, caller isolation, window binding, target changes and scoped inventory. | Document the verified host capabilities. Stop at native-only operation if routing cannot be trusted. Review any required RPC exports against packaging rules before implementation. |
| 3. Contextual Desktop view | Present external services, scope, search, groups, observed status and staged changes. Include a narrow layout and both shipped languages. | Verify two windows, unavailable targets, late events and returning to native sessions. No write actions yet. |
| 4. Confirmed session changes | Implement preview, explicit consent, idempotent application and reconciliation. Test live, reload-only and unsupported adapters independently. | Pass the external acceptance matrix with a fixture and an authorized test runtime. Ship only proven modes. |
| 5. Portable preset intent | Offer explicit per-target service mapping and diff preview in Settings. Keep native presets intact. | Demonstrate missing and duplicate names, independent authentication and zero secret transfer. Defer persistent mappings until identity and migration rules are approved. |

For each stage, update the local contract and regression tests together. Run `bun run check` and the applicable checks in `specs/verification.md`. Record supported modes and limitations. Keep optional behavior independently disableable without deleting preferences. Changes to terminal support, native editing, global runtime configuration or distribution need separate scope decisions.
