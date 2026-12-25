# MCP Deck specifications

These files define the behavior to preserve when changing MCP Deck. Start with the feature you are changing, then use its acceptance checks. The repository README explains installation and everyday use. The changelog records release history.

| Question | Specification | Main checks |
| --- | --- | --- |
| Which MCPs and actions belong on each surface? | `features.md` | `test/gui/rune-render.test.ts`, `test/gui/rune-runtime.test.ts`, `test/section-interaction.test.tsx` |
| Where does a drop land? What survives a rename, deletion or sync? | `groups.md` | `test/gui/rune-logic.test.ts`, `test/gui/rune-group-sync.test.ts`, `test/gui/rune-preferences-rpc.test.ts` |
| Which server handles each request? | `host.md` | `test/gui/rune-runtime.test.ts`, `test/todo-server.test.ts`, `scripts/smoke-opencode-gui.mjs` |
| How do we verify a change? | `verification.md` | `bun run check` and live Desktop checks |

A feature change must update the relevant contract and regression tests together. Record any deliberate removals in the changelog. A failed acceptance check is a regression to investigate. Keep the expected behavior intact until a change is explicitly agreed.

Historical articles and audits under `docs/archive/` describe earlier implementations. Use the specifications above for current behavior.
