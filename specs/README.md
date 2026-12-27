# MCP Deck specifications

These files define the behavior to preserve when changing MCP Deck. Start with the feature you are changing, then use its acceptance checks. The repository README explains installation and everyday use. The changelog records release history.

| Question | Specification | Main checks |
| --- | --- | --- |
| Which MCPs and actions belong on each surface? | `features.md` | `test/gui/rune-render.test.ts`, `test/gui/rune-runtime.test.ts`, `test/section-interaction.test.tsx` |
| Where does a drop land? What survives a rename, deletion or sync? | `groups.md` | `test/gui/rune-logic.test.ts`, `test/gui/rune-group-sync.test.ts`, `test/gui/rune-preferences-rpc.test.ts` |
| Which server handles each request? | `host.md` | `test/gui/rune-runtime.test.ts`, `test/gui/rune-preferences-rpc.test.ts`, `scripts/smoke-opencode-gui.mjs` |
| How do we verify a change? | `verification.md` | `bun run check` and live Desktop checks |
| How do we prepare, review, publish and verify a release? | `release.md` | Manual release checklist and GitHub Actions Release and Publish workflows |
| How does `/deck` open the MCP App on OpenCode Mobile? | `mobile.md` | `test/mobile-launch.test.ts`, `test/mobile-command.test.ts`, `test/mobile-app.test.ts`, sandbox and device checks |

## User approval for product changes

1. Obtain explicit user approval before adding, removing or restoring any feature or changing any interaction. If approval is unclear, preserve the existing behavior and ask the user.
2. Compatibility work, usability improvements and regression fixes all require the same approval when they change the product design.
3. Never rewrite specifications or tests to justify an unapproved change. If a check fails or a specification conflicts with the user's decision, investigate the discrepancy and follow the user's confirmed decision.

For an approved feature change, update the relevant contract and regression tests together. Record deliberate removals in the commit and include them in the formal release entry. Keep pending changes out of `CHANGELOG.md` throughout development.

## User-facing content

At every stage, including initial development, keep all user-facing content accurate, complete and ready for its audience. Never put development logs, pending changes, internal plans, temporary notes or development placeholders in it, even briefly. Keep work in progress in commit history or private working notes.

This rule covers every language and surface, including README files, changelogs, release notes, help, interface text, command output and all user-visible material in either package. Review generated content under the same rule before it reaches users.

## Product scope and proposals

MCP Deck manages MCP service organization, configuration and connection choices for OpenCode. It remains usable on its own. [Optional organization metadata](runtime-targets.md) defines the read-only window contract, data boundaries and limits. See the [delivery plan](../PLAN.md) for sequencing.

## Public distribution

MCP Deck is an independently installable public product. A new user must be able to install a published variant and use its documented features without a maintainer's checkout, private server names, local paths or optional integrations. Document prerequisites, permissions, supported host versions and limitations for each variant.

Use synthetic examples and redact diagnostics. Follow `specs/release.md` for every release, including both npm variants.
