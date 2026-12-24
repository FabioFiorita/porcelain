# files.move

Dragging a file onto a folder in the tree moves it into that folder on disk without opening it. Dragging a file onto a folder that already holds that name is refused, says so, and keeps both files.

## How to get to it (user POV)

- Review (phone width) → tab Files → drag a tree row onto a folder row (a mouse drag, or on touch a 400 ms long-press then drag).
- There is no other path: no menu item, no keyboard move. Rename cannot move an entry either, because the tree refuses a name holding `/` (`Name cannot include "/".`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
mkdir "$REPO/archive"
printf 'Already in the folder\n' > "$REPO/archive/clash.md"
printf 'Notes to move\n' > "$REPO/move-me.md"
printf 'Notes that clash\n' > "$REPO/clash.md"
```

For the move, press on the source row, moves onto the target row and releases there, as a mouse would.

`files-move.test.tsx` moves `move-me.md` into the folder, refuses `clash.md`, and moves two open files whose tabs follow, reading the server for the first two.

### Observable proof

Disk shows moved file only in archive; refused clash preserves both texts. File POSTs answer 200 and 409 respectively.

## Gotchas

- A folder cannot be dropped into itself or its own descendants; the tree refuses that drop before any request is sent.
- A move is refused while the file, or a file inside the moved folder, has an unsaved draft open in the editor.
