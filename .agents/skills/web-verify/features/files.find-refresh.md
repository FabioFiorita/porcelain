# files.find-refresh

When the open file changes on disk while the find bar is open, the file view shows the new text and the match count is recomputed on it, never naming a match past the new last one.

## How to get to it (user POV)

- Review → Files → right-click a changed file → Open file → `Mod+F` (find shortcut), while another writer changes the file on disk.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
printf 'needle one\nneedle two\nneedle three\n' > "$REPO/notes.txt"
```

The second write happens after the third match is selected.

`files-find-refresh.test.tsx` steps to "3 of 3", rewrites the file with one match and expects "1 of 1" with the search kept.

### Observable proof

After external write, result count clamps to 1 of 1 without reload; record the triggered refetch.

## Gotchas

- The new text arrives through the server's file watcher and a live update; give it a moment and take Inspect the accessibility tree again if it still shows the old lines.
- replacing the field contents leaves focus in "Find in file", which is where `Enter` must land to step; `Enter` anywhere else does not step.
- A single click on `notes.txt` (untracked, so a change) opens its diff, not the file; use the tree menu's "Open file".
