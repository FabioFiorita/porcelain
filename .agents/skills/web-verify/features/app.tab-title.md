# app.tab-title

The browser tab (document title) names what is shown: the open document, or the surface when no document is open, followed by ` — <project name>`; for the title, Files is the fallback surface when none is selected; Settings and the empty workspace have their own titles.

## How to get to it (user POV)

- It follows every navigation in the workspace: opening a document tab (Changes list, Files tree, History list), switching tabs, switching surface with the sheet's tabs, the rail's buttons or `Alt+1` / `Alt+2` / `Alt+3`, opening Settings.
- Read the browser document title after each settled step, using the selected driver.

## Driving it with browser

Preconditions: [surface baseline](README.md).

The exact strings, with `P` = project name ("repository" in the disposable instance):

- the Walkthrough tab: `Walkthrough — P`, or the walkthrough's title once the worktree has a Walkthrough (`Find notes by title — P` with `start --walkthrough-sample`); All changes: `All changes — P`; Specs: `Specs — P`
- a changed file or a file opened from Files: `<file name> — P` (the last path segment, e.g. `README.md — P`)
- a commit: `<first 7 characters of the oid> — P`
- branch changes: `Branch changes — P`; commit graph: `Commit graph — P`; file timeline: `Timeline of <file name> — P`
- no document open: the surface, `Walkthrough — P`, `Files — P` or `History — P`
- a worktree on a remote computer, or on this computer once it has a custom name: the above followed by ` · <computer name>`
- Settings: `Settings — Porcelain`, whatever the project or computer name
- no worktree selected (empty workspace), the pairing page and the initial HTML: `Porcelain`

`app-tab-title.e2e.ts` follows the Walkthrough, a file and a new commit, and checks that the selected side panel tab survives a reload. The computer-name suffix is in `access-environment-name.desktop.e2e.ts`.

Not in the tests: returning from Settings to an open commit brings back that commit's title.

### Observable proof

Reload the complete current path/query after each title state: title persists with its selected document.

## Gotchas

- Order matters: after the commit README.md has no changes, so its tree menu offers "Open" instead of "Open file".
- The separator is an em dash with spaces (`—`), and the computer-name suffix uses `·`.
- Switching the sidebar surface does not change the title while a file or commit document is selected (opening History over README.md keeps "README.md — repository"); with the Walkthrough selected the title stays `Walkthrough — P`. With no document open the title follows the surface, defaulting to `Files — P`.
- In an instance where another feature committed, renamed the project or gave this computer a custom name, the strings change accordingly (` · <name>` suffix on workspace titles).
