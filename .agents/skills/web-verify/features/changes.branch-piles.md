# changes.branch-piles

A branch with 20 or more changed files is sorted by what happened to each file: code and tests to read (split by folder), the same edit in several files, only imports, moved files, removed tests, removed files, and docs, data and settings. Every file is in exactly one pile. A pile folds when all of it is reviewed.

## How to get to it (user POV)

- Changes panel → Branch → Branch overview, or a pile's name; its arrow folds the files under it, and its box marks all of them reviewed. The field above filters by name or folder.
- Branch overview → a pile or one of its folders. Moved files opens the folder map, Removed tests lists the test names, and every other pile opens its diffs.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`changes-branch-piles.test.tsx` sorts a branch, opens the overview and the removed tests, marks the moved files and filters. Not in the test:

1. Moved files at 1440 and 414: the lines between folders show only on the wide one; a folder on the right unfolds its files, and a file opens its diff.
2. Hold `GET /api/worktrees/:worktreeId/branch-changes/edits`: the panel and the overview show their pending shape. Refuse it: the panel lists the files the way a small branch does, and the overview offers Try again.
3. With Supporting files off, or with fewer than 20 files, the panel keeps the ordinary list.

## Gotchas

- A move whose content changed stays in Code to read or Tests to read, and still appears on the folder map as "also changed".
- Git misses a move whose code was indented again. The pile page then names the file most of the new lines came from.
- Tests are matched by exact name, so a renamed test counts as one removed and one added.
