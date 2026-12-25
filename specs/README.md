# MCP Deck specifications

These files define the behavior to preserve when changing MCP Deck. Start with the feature you are changing, then use its acceptance checks. The repository README explains installation and everyday use. The changelog records release history.

| Question | Specification | Main checks |
| --- | --- | --- |
| Which MCPs and actions belong on each surface? | `features.md` | `test/gui/rune-render.test.ts`, `test/gui/rune-runtime.test.ts`, `test/section-interaction.test.tsx` |
| Where does a drop land? What survives a rename, deletion or sync? | `groups.md` | `test/gui/rune-logic.test.ts`, `test/gui/rune-group-sync.test.ts`, `test/gui/rune-preferences-rpc.test.ts` |
| Which server handles each request? | `host.md` | `test/gui/rune-runtime.test.ts`, `test/gui/rune-preferences-rpc.test.ts`, `scripts/smoke-opencode-gui.mjs` |
| How do we verify a change? | `verification.md` | `bun run check` and live Desktop checks |

A feature change must update the relevant contract and regression tests together. Preserve existing behavior and entry points. Only an explicit user request authorizes removal. Record each authorized removal in the changelog. Treat a failed acceptance check as a regression to investigate.
