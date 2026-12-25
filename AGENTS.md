# Repository Guidelines

## Source of Truth

Start with `specs/README.md`. Treat `specs/` as the architectural and feature source of truth. Use the root `package.json` scripts for validation.

Keep shared specifications at the workspace root. Member documentation should reference shared contracts rather than duplicate them.

## Communication

Follow Grice's conversational maxims: be informative, truthful, relevant, and clear. Prefer direct answers and concrete language. Avoid unnecessary jargon, repetition, and verbosity.

Always present local file and directory paths as inline code, never as hyperlinks or clickable file references.

Main-agent plan/build modes and mode switches do not affect subagents; never message subagents because of them.

## Commits

Use scoped Conventional Commits, with one logical change per commit. Describe enduring behavior or architectural changes, not temporary planning stages.

Commit completed work before starting the next independent phase, unless explicitly instructed otherwise.