# reviews.mark-all

The All changes document's File review actions popover button marks every changed file reviewed in one request; a file that changes on disk afterwards becomes eligible again ("Mark all 1 file reviewed"), and once everything is reviewed the same button reads "Unmark all" and clears every mark.

## How to get to it (user POV)

- The All changes document (Review → Changes panel → "All changes", or `entry=all-changes`): progress count button "File review actions: r of n files reviewed", opening a popover with "Mark all reviewed", accessible name "Mark all <n> files reviewed"; it becomes "Unmark all" when every reviewable file is reviewed.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
printf 'Notes to review\n' > "$REPO/NOTES.md"
```

`reviews-mark-all.test.tsx` marks both files, changes one on disk, marks it again and unmarks all, reading the server each time. Not in the test:

1. The heading's progress reads "0 of 2 files reviewed" before marking. Marking folds both diffs (buttons "Expand README.md", "Expand NOTES.md") and announces "Marked 2 files."
2. Reload after marking: File review actions still offers Unmark all.
3. After NOTES.md changes on disk, its mark button reads "Mark changed NOTES.md as reviewed" with the badge "Changed since reviewed". Marking all again announces "Marked 1 file. Skipped 1."

## Gotchas

- Bulk counts exclude already reviewed current files; unmark first. On a Walkthrough worktree, bulk controls live in All changes.
- Leave marks cleared and remove NOTES.md before another file-count journey.
