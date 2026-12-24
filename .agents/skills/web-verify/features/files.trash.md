# files.trash

Moving a file to the trash from the tree, after a confirmation, moves it to the system trash and removes it from the tree. A tab open on the file, or on a file inside a trashed folder, closes, and its neighbour is shown. Trashing a file another writer already removed is refused, and the dialog says "Path not found".

## How to get to it (user POV)

- Review (phone width) → tab Files → right-click a row → menuitem "Move to trash" → alertdialog "Move <name> to the trash?" → button "Move to trash".
- Review → tab Files → right-click a row under "Pinned" → menuitem "Move to trash".

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
printf 'Notes to throw away\n' > "$REPO/old-notes.md"
printf 'Notes another writer removes\n' > "$REPO/gone-notes.md"
```

On Linux the sandboxed server keeps its XDG data home in the instance folder, so the trash is `$REPO/../data/Trash` (`info/*.trashinfo` names the original path, `files/` holds the content).

`files-trash.test.tsx` moves a file to the trash, refuses one that another writer removed while the dialog was open, and closes the tab of an open file.

Not in the test: the dialog for an untracked file begins "This is part of the agent’s changes.", and `grep -l 'old-notes.md' "$REPO"/../data/Trash/info/*.trashinfo` prints one file.

### Observable proof

Read removed path and instance `.trashinfo`; original path is recorded. Refused trash leaves README untouched; reload omits old-notes.md.

## Gotchas

Trash opens nothing, so the sheet stays open. Do not click "Side panel" while it is open.

- Two elements read "Move to trash": the menu's menuitem and the dialog's button. Keep the role in the address.
- When the file is already gone the server checks the disk itself when you confirm, so no watcher delay matters after the `rm`.
- On macOS the sandbox sets `TRASH_FALLBACK=1`, and the trash location differs from the Linux path above.
