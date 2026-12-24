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

`reviews-reload-layout.e2e.ts` reloads tabs, a pin and a collapsed diff, reloads a split with the right pane focused, and returns to a worktree with its document and focused pane. `reviews-unfinished-comment.e2e.ts` does the same with a half-written comment, and changes its line before it is saved.

## Gotchas

- Reload the exact path/query when testing an explicit document address. An address with no document uses the saved selection for that worktree. Inactive Close buttons remain accessible while transparent.
- Focus is saved per worktree or immutable review revision in the existing layout record. Reloading a split restores logical pane ownership without forcing DOM focus into an editor or composer. Old saved records default to the left pane.
- Typed text that was not saved, for a line, a file, a step, a saved draft being edited, the review and a pull request comment, persists locally per computer until it is saved, sent or discarded. Escape keeps it, Discard throws it away. A comment on a line, saved or not, moves with it when lines are added above, if its text appears once in the file; otherwise it stays and says the lines changed. Text whose line is no longer shown is under Unfinished in the Comments dialog.
- Tabs/pins/folds persist locally. Reset via Unpin, close file tabs and Expand README.md.
