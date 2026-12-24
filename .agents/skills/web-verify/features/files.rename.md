# files.rename

Renaming a tree entry moves it on disk and shows the new name without opening it. A tab already open on the file, or on a file inside a renamed folder, follows it to the new name. Renaming onto a name already in that folder is refused before any request is sent, and both files keep their content.

## How to get to it (user POV)

- Review (phone width) → tab Files → right-click a row → menuitem "Rename" (it is the first item for a file, so `ArrowDown` then `Enter` reaches it too).
- Review → tab Files → right-click a row under "Pinned" → menuitem "Rename".
- `F2` on the focused tree row.
- From a filtered result (including an untracked file in unopened folders), Rename clears search, loads its parent folders, and focuses the inline name in the normal tree. Cancel keeps the search cleared and the original file unchanged.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
printf 'Notes to rename\n' > "$REPO/draft-notes.md"
```

`files-rename.test.tsx` renames a file, refuses a name that exists, renames from a filtered search and from Pinned, and checks that open tabs follow, also when one opens to the side during the request. `files-search.desktop.e2e.ts` renames with `F2`.

Not in the tests: the refused name sends no request.

### Observable proof

Read renamed file/content and unchanged collision targets. Reload Review → Files: new name remains, old name is absent.

## Gotchas

A rename opens nothing, so the sheet stays open. Do not click "Side panel" again while it is open.

- The clash is refused by the tree before any request: only the toast "Invalid name" shows, never the server's alert. A name holding `/` is refused the same way (`Name cannot include "/".`), so rename never moves an entry to another folder.
- `F2` needs a focused tree row without opening it. Clicking a file row opens the file and closes the sheet, so drive rename through the menu.
- The textbox name follows the row (`Rename <name>`), so address it with `/^Rename /`.
