# projects.hide-file

Hiding a file from the Files tree's context menu takes it out of the tree and the server keeps it hidden for the whole project; a row under All files (`N hidden files` with a Show button) reveals hidden entries, and `Show file` returns the file for good.

## How to get to it (user POV)

- Workspace → `Side panel` (phone width; at desktop width the review sidebar stands beside the document) → tab `Files` → right-click a file → `Hide file`. A folder gets `Hide folder`.
- With at least one hidden entry, region "All files" ends with a row naming them (`1 hidden file`, `3 hidden folders`, or `N hidden items` when mixed) and a button `Show`; once clicked it reads `Hide` and the hidden entries reappear in the tree.
- On a revealed hidden entry, right-click → `Show file` (`Show folder`; a file inside a hidden folder offers `Show <folder name>`).
- `Alt+1` goes to the Files surface (the tree itself still needs the `Side panel` sheet at phone width).

## Driving it with browser

Preconditions: [surface baseline](README.md).

`projects-hide-file.test.tsx` hides README.md from its context menu, shows the hidden entries and shows the file again, reading the server each time. Not in the test: reload while it is hidden. "1 hidden file" and button "Show" are still there, because the preference comes back from `GET /api/projects/<projectId>/file-preferences`.

### Observable proof

Reload hidden and shown states: "1 hidden file" and absent README, then visible README without the hidden row.

## Gotchas

- Project preferences persist on the server; leave README shown before another map. The hidden row changes with the hidden count.
