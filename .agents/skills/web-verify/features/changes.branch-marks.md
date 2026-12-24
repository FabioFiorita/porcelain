# changes.branch-marks

A file marked reviewed in the branch review is reviewed only for the checked-out branch: switching the worktree to another branch shows the file unreviewed there, and switching back shows the mark again, live and without a reload.

## How to get to it (user POV)

- Workspace → button "Side panel" → tab "Changes" → tab "Branch" → button "<file> · <status>" → the document bar's toggle button "Reviewed" (shortcut R; `aria-pressed` shows the state). It is the only reviewed control in a single-file view.
- Right-click the file row in the Branch list → menuitem "Mark as reviewed" (it reads "Unmark as reviewed" once marked).
- The Branch document ("All branch changes") toolbar has a bulk "Mark all … reviewed" button.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
git -C "$REPO" switch -c feature
printf 'first line\n' > "$REPO/notes.md"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add notes"
```

`changes-branch-marks.test.tsx` marks notes.md on the branch, checks that the uncommitted review has no mark, switches to a `copy` branch and back, and reads the marks from the server after marking.

Not in the test: on `copy`, `$C server reviewed-files refs/heads/copy` lists no mark.

### Observable proof

Reload the current URL: Reviewed persists. `$C server reviewed-files <branch ref>` distinguishes feature/copy; mark PUT and branch-scoped GETs answer 200.

## Gotchas

- The single-file view has one reviewed control, the bar's "Reviewed" toggle; the Branch row context menu → Mark as reviewed is the other way in.
- Wait for live branch selection. README’s initial change is also committed by add --all. Setup leaves feature/copy; reset before another map.
