# reviews.supporting-files

Code comes first: changed tests, docs, data and config, assets and deleted files share one collapsed Supporting files group in the Changes panel, with a section for each, and follow the code in every code document. The code and the supporting files each open alone. The Supporting files setting is on by default; a computer that saved its settings keeps the value it saved.

## How to get to it (user POV)

- Settings → Changes & Git → Supporting files; Changes panel → Uncommitted or Branch → Supporting files; Uncommitted also has Code changes and Open all supporting files; Branch has Branch code changes.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Create untracked `search.ts` and `search.spec.ts` in `REPO` before loading. Keep the initial modified README.md, for three changes.

1. Open Review → Changes. Changed files lists search.ts only. Expand Supporting files (2 files): Tests (1 file) holds search.spec.ts and Docs (1 file) holds README.md. A section with more than eight files starts collapsed.
2. Open Code changes: "1 uncommitted code change", search.ts only. Open all supporting files shows "2 uncommitted supporting files", unfolded. Mark all and verify `$C server reviewed-files` contains README.md and search.spec.ts only.
3. Open All changes: search.ts is first and open; search.spec.ts and README.md follow, folded, the first file of each section labelled with its name. The table above lists the same order.
4. Delete a committed source file: it moves to a Deleted section after the others. Remove search.ts and its deletion so no code is left: the ordinary list returns, with no group and no Code changes row.
5. Commit everything on a branch and open Changes → Branch: the same group follows the code, and Branch code changes opens the code alone. With more than 25 changed files, the code fills the first pages before any supporting file loads.
6. On a worktree whose walkthrough has steps, each step and Other changed files keep their supporting files in a collapsed list.
7. Settings → Changes & Git shows Supporting files on. On a fresh instance choose Use these settings for this computer first ([its settings](preferences.reviews-git.md)), then turn it off: the files return to their original order with no group, on every device of this computer and after a reload. Remove the setup files when finished.

Automated coverage: `reviews-supporting-files.e2e.ts`, `supporting-files.spec.ts`.

## Gotchas

- Grouping does not remove files from progress or coverage, or mark a decision. A file of an unknown kind counts as code, and so does package.json.
- Old `entry=specs` links and saved tabs open Supporting files.
