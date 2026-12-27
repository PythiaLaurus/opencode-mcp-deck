# Production Engineering Workflow

Keep the product independently installable and usable.

## Design Before Implementation

Before implementing any feature or architectural change:

- Reason from first principles: define user needs, invariants, ownership across components, and failure modes.
- Inspect mature library implementations, established best practices, and official sources before writing custom code.
- Compare reusing a library, adapting an established approach, and building a custom solution. Cite the implementations reviewed and explain which constraints, trade-offs, and maintenance risks drove the choice. If no suitable precedent exists, describe the gap.
- Trace each affected entry point. Identify which component owns the interface, selection, authorization, execution, and recovery. Check for duplicate controls, competing sources of truth, and repeated side effects.

## Budgets, Reliability, and Product Standards

Define acceptance criteria for each affected area before implementation:

- **Performance and state**: establish a baseline and budgets for peak and retained memory and cold and warm load times. Compare measurements under the same workload. Bound cache size and lifetime; specify eviction and invalidation triggers.
- **Runtime lifecycle**: identify who opens, shares, and releases connections. Exercise concurrent use, idle cleanup, interruption, and recovery. Protect active work, pending permissions, and drafts.
- **Interface consistency**: compare typography, spacing, controls, themes, and interaction states with the corresponding OpenCode client. Check the same operation across applicable platforms, entry points, and integrated and standalone views. Explain any intentional differences.

## Delegation Channel Upgrades

Before upgrading a plugin, check for work and permissions in flight. If continuity cannot be guaranteed, defer the upgrade until work settles. Keep a rollback path.

Verify changes to the delegation channel in an isolated upgrade with a real task running across versions. Exercise a pending permission decision as well. Confirm that task identity, ownership, progress, and authorization survive, execution occurs once, and the result reaches the originating conversation exactly once. Check interruption recovery and rollback without replaying work.

## Verification, Governance, and Privacy

- Run the repository's checks for the affected areas. Review the diff and verify each acceptance criterion.
- Verify runtime behavior in the actual client. For UI changes, inspect screenshots at relevant widths, themes, and locales. Distinguish simulated checks from live client and physical device results. Report blockers and unverified cases explicitly.
- Obtain explicit user approval before adding, removing, or restoring features or changing interactions, including during compatibility or regression fixes. Never rewrite specifications or tests to justify an unapproved change.
- Exclude personal identifiers, developer configurations, work logs, test results and deployment records from tracked files, commit messages and packages. Use dedicated live test sessions, record their exact IDs and hosts privately, then archive and delete only those sessions on their original host, including after failures.
