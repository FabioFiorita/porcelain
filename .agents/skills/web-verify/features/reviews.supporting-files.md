# reviews.supporting-files

When the Supporting files setting is on, code comes first: changed tests, docs, data and config, and assets share one collapsed Supporting files group in the Changes panel, with a section for each, and follow the code in every code document.

## How to get to it (user POV)

- Settings → Changes & Git → Supporting files; Changes panel → Uncommitted or Branch → Supporting files; Uncommitted also has Open all supporting files.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Create untracked `search.ts` and `search.spec.ts` in `REPO` before loading. Keep the initial modified README.md, for three changes.

1. With the setting off, open Review → Changes. Expect README.md, search.spec.ts and search.ts in their original order, with no Supporting files group.
2. Close the phone review sheet with Escape, then Toggle Sidebar → Settings → Changes & Git. On a fresh instance choose Use these settings for this computer first ([its settings](preferences.reviews-git.md)), then switch Supporting files on and Back.
3. Open Review. Changed files lists search.ts only. Expand Supporting files · 2 files: Tests · 1 file holds search.spec.ts and Docs · 1 file holds README.md. A section with more than eight files starts collapsed. Open all supporting files shows "2 uncommitted supporting files". Mark all and verify `$C server reviewed-files` contains README.md and search.spec.ts only.
4. Open All changes: search.ts is first and open; search.spec.ts and README.md follow, folded, the first file of each section labelled with its name. The table above lists the same order.
5. Commit everything on a branch and open Changes → Branch: the same group follows the code. With more than 25 changed files, the code fills the first pages before any supporting file loads.
6. On a worktree whose walkthrough has steps, each step and Other changed files keep their supporting files in a collapsed list.
7. Reload: the setting remains, and other devices on this computer group the files too. Turn it off through Settings and remove the setup files when finished.

Automated coverage: `reviews-supporting-files.e2e.ts`, `supporting-files.spec.ts`.

## Gotchas

- Grouping does not remove files from progress or coverage, or mark a decision. A file of an unknown kind counts as code, and so does package.json.
- Old `entry=specs` links and saved tabs open Supporting files.
