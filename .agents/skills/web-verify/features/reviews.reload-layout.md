---
route: /
selectors:
  - "Side panel"
  - "Review"
  - "Files"
  - "Open file"
  - "Pin"
  - "Unpin "
  - "Changes"
  - "All changes"
  - "Collapse"
  - "Expand"
  - "Close "
tests:
  - apps/web/spec/e2e/reviews-reload-layout.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/changes/diffs
---

# reviews.reload-layout

The document layout and each diff's collapsed state are saved per worktree in the browser. Returning to a worktree or reloading restores the open and pinned tabs, the selected tab in each pane, and the focused pane. An address that names a document opens that document. A collapsed diff stays collapsed.

## How to get to it (user POV)

- Open file contents as tabs: Review → sidebar tab "Files" → click a file, or right-click its treeitem → menuitem "Open file". Explicit Changes/review entrances own diffs.
- Pin a tab: right-click the tab → menuitem "Pin"; the tab's close button becomes "Unpin <name>" and pinned tabs move to the front. Right-click → "Unpin" or the "Unpin <name>" button undoes it.
- Collapse a diff: the chevron button "Collapse <path>" in a diff header (shown when a document holds more than one file); it becomes "Expand <path>". "Collapse all" / "Expand all" folds every file; in All changes, open File review actions at the progress count to reach it.
- Reach a tab that is outside the visible strip: use "Open document list" beside the tabs, then choose its full path. The selected item is marked; pin/close/split remain on the tab. See [workspace shell](reviews.workspace-shell.md).
- Reload: any full page load of the workspace.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
printf '# Notes\n' > "$REPO/notes.md"
```

1. Navigate to `/`, then click button `Side panel`, then click tab `Files`
   Expect: in the dialog, treeitems "README.md" and "notes.md".
2. Right-click treeitem `README.md`, then click menuitem `Open file`
   Expect: the sheet closes; tab "README.md" selected.
3. Click button `Side panel`, then right-click treeitem named `notes.md`, then click menuitem `Open file`
   Expect: tab "notes.md" selected; tab "README.md" still there.
4. Right-click tab `/README.md/`, then click menuitem `Pin`
   Expect: button "Unpin README.md" (the README.md tab now reads "README.md Unpin README.md" and sits first); no "Close README.md".
5. Click button `Side panel`, then click tab `Changes`, then click button `All changes`
   Expect: the sheet closes; tab "All changes" selected after "Review"; heading "2 uncommitted changes", buttons "Collapse README.md" and "Collapse notes.md". URL carries `entry=all-changes`.
6. Click button `Collapse README.md`
   Expect: button "Expand README.md" (aria-expanded false).
7. Navigate to `<path and query of the URL step 6 printed>` (the reload)
   Expect: button "Expand README.md", button "Unpin README.md", tab "notes.md", tab "All changes" selected.

### Observable proof

Reload exact path/query: pin, third tab and collapsed README diff remain. Open a file to the side, reload while the right pane is focused and press Alt+W: only the right pane closes and the permanent Review document remains.

Open a file in each pane, select Review in the left pane, then focus the right pane. Select another worktree in the navigator and return. Review and the right pane's file are still selected, and the right pane is focused. Reload this worktree address with no document query to check the same return after remounting.

Automated coverage: `reviews-reload-layout.e2e.ts`.

## Gotchas

- Reload the exact path/query when testing an explicit document address. An address with no document uses the saved selection for that worktree. Inactive Close buttons remain accessible while transparent.
- Focus is saved per worktree or immutable review revision in the existing layout record. Reloading a split restores logical pane ownership without forcing DOM focus into an editor or composer. Old saved records default to the left pane.
- Tabs/pins/folds persist locally. Reset via Unpin, close file tabs, Expand README.md and remove notes.md.
