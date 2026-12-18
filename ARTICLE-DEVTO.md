---
title: I Got Tired of Scanning OpenCode's Sidebar, So I Rebuilt It
published: false
description: Building a searchable, keyboard-first OpenCode sidebar and testing the bundled plugin inside a terminal.
tags: opencode, typescript, tui, opensource
cover_image: https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/01-hero-sidebar.png
---

I kept losing the useful lines in my OpenCode sidebar.

[OpenCode](https://opencode.ai/) is a terminal-based coding agent. You work with it in a TUI, or terminal user interface, where it can maintain a task list, launch child agents, call tools, and connect to external services through Model Context Protocol (MCP) servers. Its sidebar is where much of that context lives.

Mine had stopped feeling like context. It had become a directory.

As I added MCP servers, the panel filled with services that were configured but usually disconnected. LSP status and Todo appeared farther down. To answer a simple question such as "What is still running?" I had to scan past information that rarely changed. The panel still worked; it just made the common path unnecessarily noisy.

I wanted the opposite: a compact view of what matters now, with every configured tool one search away. So I built [OpenCode Navigator](https://github.com/PythiaLaurus/opencode-mcp-deck), a TUI plugin that replaces the overlapping built-in sidebar sections instead of adding another dashboard.

In OpenCode 1.x, the footer keeps the project path and branch, then shows the OpenCode and Navigator versions with a separate update marker beside whichever one has a newer release.

![OpenCode Navigator with Todo, Subagents, Skills, Quick Actions, LSP, and MCP sections](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/01-hero-sidebar.png)

The visible part was straightforward. The state-management bugs and the work needed to test the plugin inside a real terminal were not.

## Start with activity, not inventory

The first question I ask while an agent is working is not "What integrations are installed?" It is "What is happening?"

That put Todo at the top. It starts expanded and shows progress across the complete task list. `All`, `Active`, and `Finished` views separate current work from completed and cancelled items. Running tasks sort before pending ones, and the header still reports completed tasks against the full count.

![Active Todo tasks in the Navigator sidebar](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/02-todo-active.png)

Subagents sit close by. OpenCode can launch child sessions, so I wanted to see active workers, retries, observed durations, recent runs, and execution errors without leaving the parent session.

Selecting a row opens that child session. `All`, `Active`, `Recent`, and `Errors` tabs keep the list useful when several workers have run.

I also had to resist making uncertain data look precise. If Navigator discovers a child that was already running, it marks the duration with a clock icon (`~` in Text fallback) because the exact start time is unknown. An idle transition is labelled `Finished`; I do not present it as proof that the task succeeded. Local events update immediately, while snapshot and worker-status polling runs every five seconds and stays visually quiet.

![Subagent errors and observed run details](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/05-subagents-errors.png)

## Skills need a safety step

OpenCode Skills are reusable instructions exposed as slash commands. A long alphabetical list was no better than my long MCP list, so the Skills section is searchable and can be limited to a few rows.

I added two ways to keep useful skills near the top. Bookmarked favorites are user-wide, and the last ten successfully inserted skills are remembered by source location as recent items. Favorites come first, recent skills follow, and everything else remains alphabetical.

For a larger collection, I file each Skill by its exact source path. Favorites remain first, then named groups and Ungrouped; a recent Skill keeps its clock marker. I change assignments in Settings or search by group name without executing anything.

![Skill groups in Navigator settings](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/38-skill-groups.png)

Selecting a skill does not immediately insert an unfamiliar command. Navigator first opens its description and source path.

From there I can accept, cancel, or choose "Don't show again for this skill." The same compact bookmark control appears in both the sidebar row and the confirmation dialog. Skipped confirmations can be restored from settings.

![Skill description, source, bookmark, and confirmation controls](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/24-skill-confirmation.png)

## MCP controls belong beside MCP state

MCP was the original source of the clutter, but hiding it completely would have made the sidebar less useful. I made each row actionable instead.

Clicking an MCP server connects or disconnects it. Radio-style indicators show state, and busy servers cannot be triggered again. `Connect all` and `Disconnect all` run eligible changes in parallel. If one server fails, completed changes remain in place and Navigator offers a retry for only the failures.

A failed row keeps its full error behind a dedicated information control instead of expanding the sidebar. The resulting scrollable dialog shows the server, status, and complete error text.

Bookmarks are separate from connection state. A favorite is saved user-wide by server name and only moves that server to the top, alphabetically within the favorite group; it never connects or disconnects it. That distinction matters when a misplaced click could start a service.

![MCP connection controls and favorite bookmarks](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/08-mcp-sidebar.png)

For larger catalogs, I added user-wide custom groups. Favorites stay in a leading bucket, named groups and their servers sort alphabetically, and assignments survive when a server is absent from the current workspace. Members sit beneath indented headings, with their status icons aligned to the group icon. An unselected bookmark appears before an item on hover or keyboard focus; a selected one stays visible. Clicking a group heading connects the members that still need it, or disconnects the connected ones once all are up, even if some rows are hidden by a filter. The heading's single radio-style icon shows whether the entire group is connected, disconnected, or changing; it doesn't label the next action. Group names are searchable in both the sidebar and Search Everything.

![MCP custom group manager](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/31-mcp-groups.png)

For repeatable setups, I added named MCP presets that record the desired enabled and disabled states. I can also link a layout preset to one MCP preset as a workspace profile.

Applying either kind of preset starts with a preview. MCP previews separate connections, disconnections, unchanged servers, and unavailable or missing servers that will be skipped. A workspace-profile preview shows both the layout and MCP changes. Nothing changes until I select `Apply`, and that action is disabled whenever the preview may be stale. Entering a workspace never applies its profile automatically, and applying one does not save the layout as the default.

![MCP preset preview with connection changes and skipped servers](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/23-mcp-preset-preview.png)

Navigator can also remember MCP state globally or per worktree, meaning the current project checkout. This has one unavoidable timing limitation: OpenCode initializes enabled MCP servers before TUI plugins. A server remembered as disabled can therefore connect briefly during startup before Navigator disconnects it.

## Code Mode runs need their own summary

An execute run can mention several MCP tools. I keep those references together under one run-level status and duration. The **In code** label matters: these are references found in the source, not proof that each nested call happened. Dynamic references remain unresolved rather than becoming guessed tool names.

The activity list lives inside MCP by default; a Behavior setting moves it to a separate section. I can open a run to browse Code, Response or Error and expand the full public JSON. Each view keeps its scroll position. A server's Code Mode/Direct action is separate from its connection switch and always opens a configuration preview before anything is written.

![Code Mode activity and source references](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/97-code-mode-activity.png)

## Search should ignore the sidebar's size

Once I made the sidebar compact, I had another problem: where should everything else go?

`Ctrl+Shift+K` opens Search Everything. It searches the full Skills, Subagents, MCP, and Actions lists, regardless of whether a section is hidden or limited to five rows. One query carries across all four tabs. Each tab remembers its own selection and scroll position until the query changes.

![Search Everything showing Skills results](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/09-search-skills.png)

The result action depends on the tab: insert a skill, open a child session, toggle an MCP server, or run a built-in OpenCode action.

MCP changes happen in place. The dialog remains open even after a failure and preserves the query and list position. Background refreshes keep cached results and do not flash a loading indicator over a list I am already reading.

I close Search Everything when the active session or workspace changes. Keeping a dialog open is not worth the risk of running an action against a stale target.

## Keyboard-first, but not keyboard-only

I do use a mouse sometimes, so every important control supports both input paths. But I designed the keyboard path first.

`Ctrl+Shift+F` moves focus into the sidebar. `Up`/`Down` or `k`/`j` move between visual rows, `Left`/`Right` move among controls on the same row, `Enter` activates, `Escape` returns focus, and `?` opens help. The command palette also contains direct focus commands for Todo, Subagents, Skills, Quick Actions, LSP, and MCP.

Quick Actions call an explicit allowlist of OpenCode's argument-free commands rather than reimplementing them. Alongside Rename, Timeline, Copy transcript, Export, and Compact, the list covers session switching and creation, forking, copying the last response, and message navigation. On OpenCode 1.x, the permissions action toggles auto-approve, and Navigator can keep that choice as a user-wide default for new sessions. On 2.x, it opens the host Settings dialog, where I change Session → Permissions between `prompt` and `auto accept`; the default lives in `cli.json`. User-wide bookmarks put selected actions first, in their configured order, in both the sidebar and Search Everything. Usage never reshuffles the list, and any action can be hidden from the sidebar independently of its bookmark. Commands unavailable on the current route or host version remain visible with a reason.

The focus, search, and sidebar shortcuts can all be changed at runtime. By default, `Ctrl+Shift+B` opens a temporary shortcut mode: `h` toggles the panel, while `t`, `a`, `s`, `q`, `l`, and `m` focus Todo, Subagents, Skills, Quick Actions, LSP, and MCP. Some terminals do not distinguish `Ctrl+Shift+B` from `Ctrl+B`, so the mode may need a terminal-friendly binding such as `Alt+S`.

For a shorter path to frequently used commands, I added a pinned icon toolbar at
the top of the sidebar content. A pin is separate from a bookmark: I can put a
Skill in the toolbar without moving it in its normal list. The searchable icon
picker includes text-mode fallbacks and per-state choices where the host exposes
them, including the 1.x permissions toggle and 2.x compaction. Overflow is a
Behavior setting: one row with More, or wrapping rows. Skill confirmation still
runs, unavailable buttons explain why they cannot run, and an empty toolbar uses
no space. On 2.x, the host title stays above it.

![Pinned Quick Actions and Skill](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/53-toolbar-permissions-off.png)

![Searchable icon picker](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/57-toolbar-icon-picker.png)

The hint now has icons and highlighted key tokens instead of a pipe-separated paragraph. Section navigation and updates have their own groups, with Escape on a separate row. I use `c` to check for an update and `u` to check then confirm it. The panel keeps focus in the prompt, wraps for narrower terminals, and respects the icon and corner-font settings. Keyboard help gets its action list from the same source.

Settings cover section visibility, order, item limits, global or current-worktree scope, named layout presets, MCP persistence, icon style, and Quick Action ordering. Behavior changes apply immediately. A seven-step first-run guide introduces the same controls, then lets me choose the visible sections on its final screen.

If I change saved settings in another OpenCode window, **Reload settings from file** brings them into this one without restarting. It waits for my local writes, then refreshes the layout, behavior, favorites, groups, and presets. I save a layout as the default before reloading it elsewhere; temporary per-session layout edits are intentionally discarded by the reload.

On OpenCode 1.x, Sections also lets me hide the session title and creation date independently while keeping Settings reachable. OpenCode 2.x renders its own title, so Navigator does not offer switches it cannot honor.

When I am moving between tasks, I want New session to land in an empty chat instead of stopping at Home. Behavior has an opt-in switch for that, scoped globally or per worktree; going Home deliberately still works. On the first launch after an upgrade, Navigator shows only changelog entries newer than the last version I ran.

I can also export the selected scope's effective layout and desired MCP states as deterministic, versioned JSON through the terminal clipboard. On import, Navigator validates the pasted JSON and previews unsupported fields as skipped. Nothing changes until I select `Apply`; then it updates the supported layout and MCP blocks atomically. Worktree paths, shortcuts, favorites, history, and trust choices stay out of the export.

![Section visibility, ordering, and item limits](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/13-settings-sections.png)

![Settings import preview](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/34-settings-import-preview.png)

## Quotas need a verified source

I wanted a quota readout, but OpenCode's session token and cost counters are a different thing. Limits uses provider-owned usage windows and reset times, starting with Codex's documented app-server RPC.

There is an account boundary here that a plugin cannot guess. OpenCode 2 reports its built-in ChatGPT account identity, which Navigator verifies against Codex. Otherwise I confirm the matching CLI account once per connection or provider, and that binding carries across models and projects. Navigator labels ordinary Codex usage as account quota shared across models. Separate model buckets require an explicit association. The section starts first and expanded; Global and Current worktree settings can hide or reorder it, while reads keep refreshing in the background.

The OpenCode 2 server plugin adds documented subscription reads for MiniMax, NanoGPT, and Copilot, plus native balances and key budgets for OpenRouter, DeepSeek, Moonshot, and other API providers. It can observe model-response rate-limit headers without making another inference request. The compact view keeps a clickable model and variant above the remaining headroom, full-width muted thin-line scale, and reset time. Refresh and Banked Resets sit in the header. The public source inventory documents missing APIs or permissions instead of filling those gaps with estimated quota.

For Console and Go on OpenCode 2.2, I call the public `client.usage.limits` API directly. Console budgets stay in USD with workspace scope; Go windows show remaining percentages and native reset times. No Navigator server is needed for this source. Authentication and network failures stay on that path with guidance or Retry, without falling back to credential reads.

For banked resets, the available count survives a missing credit detail list. The terminal and Desktop show remaining lifetime from the provider's grant and expiry dates, with explicit missing or invalid-date states. Picking a credit opens a separate confirmation after a fresh eligibility check; a full usage bar alone is not permission to redeem one. If the request times out, the pending attempt keeps one idempotency key for reconciliation, including after a restart. Changing the model, session, or linked account closes a stale confirmation.

Each credit now has a separate card. Status, expiry and the review action stay inside its boundary, with icons from the host or terminal icon set. Longer provider messages appear on demand in Desktop, or during review in the terminal, so they do not drown out the dates.

![Account-bound confirmation before using a reset credit](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/41-reset-confirmation.png)

## Versions, reports and a steadier sidebar

Disabled native Todo now has an enable action with a server-config picker and
confirmation. Setup changes the flag, not the task list, and never invokes the
model. The seven-slide tour covers that flow, toolbar customization and About,
with scrollable content that keeps navigation visible in short terminals.

![The short-terminal setup guide keeps its navigation visible](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/94-setup-short.png)

Settings now has an About tab for version information, update checks and
reopening release notes by version. Reading that history does not consume the
first-launch upgrade notice. The bug-report editor offers a confirmed send
through authenticated `gh` and an independent Open in browser path. Both use the
repository's real Bug type. Only visible software/platform details are included
by default, and the report remains editable.

Each toolbar button accepts zero to three ordered icons and optional custom text,
including text-only labels. More and wrapping use the real bounded widths, while
state changes keep a reserved width. Picker edits remain drafts until Pin or Save.

I also reproduced a typing-related flash: host command-state updates recreated
Quick Action rows. Using stable command IDs preserves their hover/focus state
while labels and availability still update. Toolbar hints use the existing gap,
so pointing at a button no longer pushes Limits down.

![About and update status](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/67-settings-about.png)

![A separate preview before sending a Bug report](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/74-bug-report-confirmation.png)

## The bug was a second copy of Solid

Navigator is written in TypeScript and TSX with Solid and OpenTUI. An early build looked correct, accepted clicks, and wrote the new setting to disk. It simply did not update the screen.

After restarting OpenCode, the changed section appeared in its new state. That narrowed the problem to reactivity rather than persistence.

The bundle contained another copy of Solid. Navigator's components were creating reactive state in a different runtime from the one mounting them inside OpenCode. The event fired and the state changed, but the host did not observe the update.

I could not fix that with another signal or a forced redraw. I had to keep `solid-js` and the OpenTUI packages external when building `dist/tui.js`, so the plugin shares the host's reactive runtime. A source-level component test can miss this bug because the test and component may accidentally use the same duplicate runtime.

## Preferences have to survive two OpenCode windows

Settings introduced a quieter data problem. I often have more than one OpenCode process open. If both read the same preferences, change different values, and write them back, a plain `writeFile` makes the last process win and can leave a partially written file after interruption.

Navigator stores validated, unversioned preferences under OpenCode's state directory. Writes go to a temporary file and then use `rename`, so readers see either the old complete file or the new complete file.

A lock file records the owner's PID to serialize writers. If that process has died, a later process recognizes and removes the stale lock.

That one file holds layout and behavior overrides, remembered MCP states, onboarding state, Skill confirmation choices, favorites, recent skills, and presets. Configured defaults can come from the plugin options, `~/.config/.opencode-navigator/settings.json`, and a commit-safe `.opencode/navigator.json`; those sources deep-merge in that order. For a team profile, I copy the worktree's portable settings, preview `opencode-mcp-deck-profile save Focus`, then write it with `--apply` and commit the project file. A teammate still chooses Preview & apply after restarting OpenCode. Saved global preferences, worktree overrides, and temporary session state remain above the configured defaults. Personal history, favorites, trust decisions, and paths are deliberately excluded from the declarative files.

## Test the bundle users actually load

The duplicate-runtime bug changed what I considered a meaningful test.

The test suite now builds the unminified `dist/tui.js` that users load. Rendering tests open that output through OpenTUI's test renderer, click controls, type into filters, and assert the resulting character frame. Other tests exercise keyboard navigation and lists containing 500 rows. An end-to-end smoke test starts the built plugin in OpenCode through a pseudo-terminal (PTY).

This takes longer than testing source modules alone, but it covers the boundary where my most confusing bug actually lived: bundling and host integration.

Screenshots go through an equally concrete path. A pinned Linux ARM64 Docker image starts the TUI in Ghostty on a virtual X11 display with a pinned JetBrains Mono Nerd Font. The gallery covers native workspace budgets, Go allowance, sign-in guidance, Retry and native Todo setup alongside the session views. Several scenes deliberately omit the bundled corner font, preserving the supported rectangular-highlight mode. Running the harness requires Docker with Linux ARM64 support.

Every displayed task, session, workspace, path, skill, server, error, and preset is synthetic and deterministic. Verification renders the scenes again to a temporary directory and fails if any PNG differs.

![Text fallback mode rendered by the screenshot harness](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/28-text-fallback.png)

Screenshots are documentation, but in this project they are also rendering regression tests.

## One core, separate terminal and Desktop views

![Search Everything in Desktop](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/gui/02-desktop-search-skills.png)

![Navigator mini-window inside Desktop](https://raw.githubusercontent.com/PythiaLaurus/opencode-mcp-deck/main/screenshots/gui/14-desktop-mini-window.png)

Navigator 0.27 adds an experimental Desktop interface. The package has a separate `./gui-experimental` export built with OpenCode's official GUI preset. The TUI keeps its own build and renderer.

The smaller details follow the host too: completed Todo rows are crossed out, section arrows use native icons, and loading uses the host indicator. I removed the sidebar's duplicate model/effort selectors; those stay under chat. Drag handles reorder sections and toolbar buttons, with Space and arrows for keyboard users. Update progress reports the active stage rather than inventing a percentage for installers that expose no byte totals.

The header gives the session title its own full-width row. Familiar actions use native icon buttons with tooltips and accessible names; Banked Resets and account linking keep text. Successful quota reads show just the update time above the data instead of repeating the account-scope explanation.

Settings now has categories for Layout, Behavior, Quick Actions, Skills, MCP, Presets and About. I can leave a draft in one category and return to it without losing the text. MCP uses native switches in the sidebar and Search Everything. Group switches act on the full group, even when a filter hides some servers, and failures have a separate information control.

I moved the reusable session models, validators and action workflows behind headless entries. Native GUI components handle the presentation. This keeps Skill trust, MCP previews, account identity and reset retries in the same implementation instead of growing a second set of product rules.

The native panel and opt-in in-app mini-window share one leased runtime. Switching between them preserves filters without starting another polling loop. Private preferences still use the existing file and lock through typed IPC; the native GUI store holds placement state only. Remote sessions use their own server client and never fall back to local provider credentials.

Desktop verification uses the official OpenCode 2.2.6 Linux ARM64 package. Browser Web and detached OS windows are outside this release. Desktop loads the package from its global server plugin configuration, not a CLI-only `cli.json` entry. See the README for that setup. Its screenshots come from the real Desktop renderer on a virtual display; Ghostty still renders the terminal gallery.

## Installation

OpenCode Navigator supports only the latest stable release in each major line:
OpenCode **1.19.5** and **2.2.6**, verified with separate real-host checks.

The 2.2 adapter reads the host's reactive Skill, MCP and session caches and uses
its keymap layers. I retain exact Skill IDs instead of reconstructing them from
names. The shared preferences file and nested-dialog restore remain Navigator
features because the public host APIs do not offer their cross-host semantics.

### OpenCode 1.x

Install Navigator for the current project:

```sh
opencode plugin opencode-navigator
```

Add `--global` to install it for every project:

```sh
opencode plugin --global opencode-navigator
```

The command adds the package to the `plugin` array in `tui.json`. Disable the overlapping built-in sidebar sections in the same file to avoid duplicates:

```json
{
  "$schema": "https://opencode.ai/tui.json",
  "plugin": ["opencode-navigator"],
  "plugin_enabled": {
    "internal:sidebar-context": false,
    "internal:sidebar-mcp": false,
    "internal:sidebar-lsp": false,
    "internal:sidebar-todo": false
  }
}
```

Use `.opencode/tui.json` for one project or `~/.config/opencode/tui.json` globally, then restart OpenCode.

### OpenCode 2.x

Install Navigator through the OpenCode 2 plugin manager:

```sh
opencode plugin add opencode-navigator
```

The command updates the `plugins` array in the global `~/.config/opencode/cli.json`. The equivalent configuration is:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": ["opencode-navigator"]
}
```

OpenCode 2.x has no project-local `cli.json`. Navigator replaces the `sidebar.content` slot, so the built-in sidebar overrides required for OpenCode 1.x are not needed.

On OpenCode 2.1, I enable `"experimental": { "todo": true }` in the host server
configuration and use its built-in `todowrite` through ordinary chat. Navigator
reads the same completed calls as the native sidebar, including the session's
revert boundary. Filters, status groups, progress, Refresh, and retry stay in the
sidebar. The host's Todo schema has content and four statuses, without priority.

The optional Navigator server entry `"plugin": ["opencode-navigator"]` now serves
provider quotas and the read-only archive of earlier Navigator tasks; native Todo
viewing works without it. On a 2.x-only installation it can live in
`~/.config/opencode/opencode.json`. When keeping 1.x too, I pass these 2.x-only
settings through `OPENCODE_CONFIG`. I can review the archive and transfer its
content/statuses through chat. OpenCode owns the native tool's instructions;
LSP remains hidden on 2.x.

### Rounded selections and the corner font

Nerd Fonts, which add icon glyphs to programming fonts, provide Navigator's normal icons. They do not contain the four mask glyphs used to round multiline selection corners. For those, install the small OpenCode Navigator Corners fallback font on the computer that displays the terminal:

```sh
npx --yes --package=opencode-mcp-deck opencode-mcp-deck-font
```

The installer requires Node.js 20+ and npm. Run it on the local computer even when OpenCode runs over SSH. Keep your primary Nerd Font selected, fully quit and reopen the terminal application, and then restart OpenCode. Restarting only OpenCode may leave the terminal's previous font cache active.

If you do not want an additional font, turn off **Settings -> Behavior -> Multiline corner font**. Navigator keeps Nerd Font icons and rounded single-line controls, but renders multiline highlights as clean rectangles instead of missing glyphs. Full Text fallback remains available when Nerd Font icons are unavailable too.

## What the plugin cannot fix

Navigator uses the full sidebar slot OpenCode provides, but OpenCode currently fixes the outer panel at 42 columns. There is no honest plugin setting for making it wider.

Todo priority is read-only in the sidebar: the OpenCode 1.x host does not expose a Todo mutation API to TUI plugins, while OpenCode 2.x uses the separate agent tool. Language Server Protocol (LSP) badges can reveal the full server ID in place on 1.x, but Navigator does not show a root/status dialog because the host may report an empty root and does not expose the underlying diagnostic error text. MCP startup ordering has the brief-connect limitation described earlier.

I would rather state those boundaries plainly than add controls that pretend the plugin has authority it does not.

## What I still want to learn

Navigator now covers the sidebar workflow I wanted: monitor current work, find hidden or limited items quickly, and keep configuration close to the controls it affects. That workflow is personal, though. Some people never touch a mouse. Some have two MCP servers; others have fifty. Some do not use Todo at all.

The source and documentation are on [GitHub](https://github.com/PythiaLaurus/opencode-mcp-deck), and the package is on [npm](https://www.npmjs.com/package/opencode-navigator). The repository also contains the [screenshot gallery](https://github.com/PythiaLaurus/opencode-mcp-deck/tree/main/screenshots).

If you try it, I'd like to know what still feels hard to reach, which section you'd remove, and what breaks with your terminal, theme, or configuration. Bugs and feature requests are welcome in [GitHub Issues](https://github.com/PythiaLaurus/opencode-mcp-deck/issues), or tell me in the comments how you use OpenCode's sidebar.
