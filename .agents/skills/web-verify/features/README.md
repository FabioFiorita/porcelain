# Web feature map

Read [web verification](../SKILL.md) for lifecycle, pairing and failure injection, then choose a feature below.

## Baseline preconditions

- From the repository root set `C=.agents/skills/web-verify/scripts/cli`; run `$C doctor`, then `$C start --browser-fixture`. Read its card and private `connection.json`. Set `REPO` to `fixtures.repositoryPath`, `HOME_DIR` to `fixtures.projectHome`, and `WEB` to `webUrl`.
- Open the card’s `browser fixture` URL in a fresh browser context. For a map that starts unpaired, use plain `$C start` and open the web URL. Reloads keep the browser session.
- The default recipe viewport is phone width, 414 × 896; use 1280 × 800 for desktop proof unless the map specifies another size. At phone width: `Toggle Sidebar` opens the navigator; `Side panel` or `Alt+Shift+R` opens the `Worktree review` sheet. Opening a document closes that sheet; reopen it for the next tree action. Actions that open no document leave it open, so do not click the covered Review button.
- At 1280px and wider the rail (navigation "Side panel" of toggle buttons) switches the docked panel; clicking its pressed button hides the panel, so choose a different view or use the keys. Without a `surface` selection the panel opens on Changes when the worktree has uncommitted or branch changes, and on Files when it has neither. Choose Files before using the tree. `Alt+1`, `Alt+2`, `Alt+3` open Files, Changes/Review and History (and the sheet at phone width). Explicit surface/document URL selections survive this default.
- A map tagged (desktop) below, `shell: desktop` in `$C features`, needs `$C start --desktop` for desktop-mode views. Native bridge, menu and sheet proof requires desktop verification. Drafting maps need `$C start --coding-tool`.

## Driving conventions

- Routes are full loads at `WEB`; wait for settled URL/title and expected content, not just the toolbar. Prefer roles and exact quoted names. Slash-delimited patterns are regexes. Scope repeated handles by region, dialog or tablist; inspect a fresh accessibility tree when a step differs.
- Snapshots may omit editor, iframe or selected-option contents. Inspect the frame, screenshot, select value or real file. For contenteditable, select all and insert text without an unintended blur.
- Shell/Git setup runs in `REPO`, whose commits use Porcelain Development. Walkthrough journeys use `start --coding-tool` and write through the app; retained-reader fixtures seed stored data directly.
- `$C remote start` owns a second disposable server; `$C remote pairing-link` mints its link (`--trusted` grants update permission). Cross-origin desktop-mode views use that computer's credential.
- For refusal, held-read and live-outage journeys, use [failure injection](../SKILL.md#inject-browser-failures), install routes before navigation and restore them in `finally`. Record HTTP method/path/status/content type/payload; distinguish cancelled requests from failed responses. The CLI has no browser commands.

## Feature entry contract

Each map has one short behavior paragraph, then three sections: How to get to it (user POV), Driving it with the surface harness, and Gotchas. Keep user paths, stable handles, required state, commands and observable proof. `apps/web/features.ts` names each map under its route with its tests, API endpoints and optional desktop shell tag for `pnpm features:check`; it is not evidence that a journey passed.

When a map names a test for a journey, that test is the list of steps: read it for the control names and their order. Do the journey by hand when your change touches it, and check by hand what the map lists as not in the test. In a map, write only what no test does. When you delete a test, move the steps only it had back into the map.

## Evidence

Use the [shared evidence reference](../../verify-core/evidence.md) for screenshots, readbacks, measurements and gaps.

## Features

- [reviews.overview](reviews.overview.md) — The pull request, the agent's page and the ways to review in one place.
- [reviews.workspace-shell](reviews.workspace-shell.md) — Navigator pixel width, document menu and compact comparison controls.

- [reviews.walkthrough-page](reviews.walkthrough-page.md) — The Walkthrough tab, its steps and their code.

- [access.device-trust](access.device-trust.md) (desktop) — Trust grants, revocation and trusted pairing links.
- [access.disconnect](access.disconnect.md) — Session disconnect, draft refusal and return to pairing.
- [access.environment-name](access.environment-name.md) (desktop) — Computer naming, icon and persistence.
- [access.foreign-link](access.foreign-link.md) — Refuse links for another installation without pairing a device.
- [access.pair-open-page](access.pair-open-page.md) — Pairing-page entry and return destination.
- [access.pairing](access.pairing.md) — Pairing, invalid links and session restoration.
- [access.remote-access](access.remote-access.md) (desktop) — Network routes, addresses, failures and recovery.
- [access.remote-computers](access.remote-computers.md) — Pair, list and forget remote computers.
- [access.remote-detail](access.remote-detail.md) — Computer details, stale state and safe return.
- [access.remote-update](access.remote-update.md) — Remote update offers, trust and execution.
- [access.restore-outage](access.restore-outage.md) — Session restore failures and reconnection.
- [access.service-update](access.service-update.md) — Version offers, progress, failures and recovery.
- [access.share](access.share.md) (desktop) — Pairing links, devices and revocation.
- [app.component-library](app.component-library.md) — Development primitives under messy, slow, empty, failed and offline data.
- [app.not-found](app.not-found.md) — Unknown routes, invalid worktrees and recovery.
- [app.settings-entry](app.settings-entry.md) — Default and unknown Settings sections.
- [app.settings-page](app.settings-page.md) (desktop) — Settings sections, keyboard entry and return.
- [app.settings-scope](app.settings-scope.md) (desktop) — Settings categories in each shell.
- [app.settings-without-sharing](app.settings-without-sharing.md) — Browser Settings, paired computers and permission-gated device controls.
- [app.shell](app.shell.md) — Unpaired routes and pairing instructions.
- [app.tab-title](app.tab-title.md) — File, commit, review and Settings titles.
- [changes.branch-base](changes.branch-base.md) — Base selection and URL persistence.
- [changes.branch-marks](changes.branch-marks.md) — Branch-scoped reviewed marks.
- [changes.branch-read-more](changes.branch-read-more.md) — Diff pagination and retained content.
- [changes.diff-recovery](changes.diff-recovery.md) — Changed-worktree recovery during diff loading.
- [changes.image-versions](changes.image-versions.md) — A changed image before and after.
- [changes.hidden-lines](changes.hidden-lines.md) — Opening the unmodified lines of a diff.
- [changes.live-update](changes.live-update.md) — External writes, additions and removals.
- [changes.many-diffs](changes.many-diffs.md) — Large change lists and complete diff loading.
- [changes.merge-review](changes.merge-review.md) — A large branch reviewed claim by claim until no file is left.
- [changes.organized-diff](changes.organized-diff.md) — The branch diff in the order worth reading.
- [changes.review-branch](changes.review-branch.md) — Uncommitted and branch comparisons.
- [changes.whitespace](changes.whitespace.md) — Hiding changes to spaces and tabs.
- [files.create](files.create.md) — Create files and folders, cancel and validate names.
- [files.duplicate](files.duplicate.md) — Duplicate files beside the original and open the copy.
- [files.edit-conflict](files.edit-conflict.md) — Concurrent changes and conflict recovery.
- [files.edit](files.edit.md) — Edit, save, autosave and return.
- [files.editor-reopen](files.editor-reopen.md) — Editor reopening and restored state.
- [files.find-refresh](files.find-refresh.md) — Search refresh after filesystem changes.
- [files.find](files.find.md) — Find text within a file and navigate matches in reader or editor.
- [files.html-preview](files.html-preview.md) — HTML preview, source and sandbox limits.
- [files.image-preview](files.image-preview.md) — Image loading and unsupported content.
- [files.markdown-preview](files.markdown-preview.md) — Markdown reading, links and source.
- [files.move](files.move.md) — Move entries and verify their destinations.
- [files.pin](files.pin.md) — Pin, open and unpin files.
- [files.quick-open](files.quick-open.md) — Keyboard file search and opening.
- [files.return](files.return.md) — Retained file reading and browsing position; explicit diff review.
- [files.rename](files.rename.md) — Rename entries and preserve navigation.
- [files.text-search](files.text-search.md) — Find text in every file and open one at the line.
- [files.timeline](files.timeline.md) — Per-file history and commit navigation.
- [files.trash](files.trash.md) — Trash confirmation, persistence and missing-path refusal.
- [files.tree-expansion](files.tree-expansion.md) — Folder expansion, collapse and refresh.
- [git-actions.commit-branch-moved](git-actions.commit-branch-moved.md) — Moved-branch refusal and recovery.
- [git-actions.commit-draft](git-actions.commit-draft.md) — Commit a typed message when no coding CLI is available.
- [git-actions.commit](git-actions.commit.md) — Commit entry, message, submission and receipt.
- [git-actions.discard](git-actions.discard.md) — Discard confirmation and resulting files.
- [git-actions.draft-commit](git-actions.draft-commit.md) — Draft generation, editing and commit.
- [git-actions.follow-receipt](git-actions.follow-receipt.md) — Receipt progress and terminal outcomes.
- [git-actions.push](git-actions.push.md) — Refuse an unusable remote URL without setting an upstream.
- [git-actions.stale-draft](git-actions.stale-draft.md) — Stale file selection and refresh.
- [git-actions.stash](git-actions.stash.md) — Stash creation and working-tree readback.
- [git-actions.suggested-step](git-actions.suggested-step.md) — Suggested next Git action.
- [history.browse](history.browse.md) — History entry, loading and navigation.
- [history.copy-commit](history.copy-commit.md) — Copy full commit IDs and messages.
- [history.graph](history.graph.md) — Branch graph and commit selection.
- [history.list](history.list.md) — Commit rows with metadata, ref labels and merge markers.
- [history.open-commit](history.open-commit.md) — Commit details and file comparisons.
- [projects.hide-file](projects.hide-file.md) — Hide, show and restore file preferences.
- [projects.manual-selection](projects.manual-selection.md) — Register only explicitly opened repositories, without automatic discovery.
- [projects.open-folder](projects.open-folder.md) — Open project and folder selection.
- [projects.open-linked-worktree](projects.open-linked-worktree.md) — Linked worktree entry and selection.
- [projects.open-remote](projects.open-remote.md) (desktop) — Remote computer and workspace selection.
- [projects.remote-workspace](projects.remote-workspace.md) (desktop) — Remote routes, reviews and recovery.
- [projects.remove](projects.remove.md) — Project removal and cancellation.
- [projects.rename](projects.rename.md) — Project naming and persistence.
- [projects.review-pull-request](projects.review-pull-request.md) — Open a project's pull request as a worktree from the project menu.
- [preferences.reviews-git](preferences.reviews-git.md) — Changes & Git settings each computer keeps, their starting defaults and the computer picker.
- [projects.search](projects.search.md) — Search, filters, checkout selection and deferred summaries.
- [projects.worktree-actions](projects.worktree-actions.md) — Worktree branch switching and one-off deletion choices.
- [projects.pull-request-document](projects.pull-request-document.md) — PR source links keep their checkout and computer; archive returns after cleanup.
- [reviews.changed-file-menu](reviews.changed-file-menu.md) — File menus, marking and timeline.
- [reviews.mark-all](reviews.mark-all.md) — Batch file marking and completion.
- [reviews.by-keyboard](reviews.by-keyboard.md) — Files, lines, comments and panels without the mouse.
- [reviews.mark-file](reviews.mark-file.md) — File marking, unmarking and changed content.
- [reviews.open-to-side](reviews.open-to-side.md) — Open files and commits in the other document pane.
- [reviews.reload-layout](reviews.reload-layout.md) — Reload and retained document layout.
- [reviews.side-panel](reviews.side-panel.md) — The rail and its docked Files, Changes and History panel.
- [reviews.supporting-files](reviews.supporting-files.md) — Keep tests, docs, data and assets after the code.
- [reviews.split-shortcuts](reviews.split-shortcuts.md) — Split views and keyboard controls.

- [projects.walkthrough-settings](projects.walkthrough-settings.md) — Default writer, project overrides, effort and automatic mode.
