# files.create

New file and New folder create an entry through an inline tree field; a created file opens immediately, while a folder leaves the tree open.

## How to get to it (user POV)

- Review (phone width; opens the sheet "Worktree review") → tab Files → button "Create file or folder" (+) in the panel header → menuitem "New file" or "New folder". These create at the worktree root.
- Right-click a folder row in the tree → menuitem "New file" or "New folder": creates inside that folder.
- Keyboard: `Alt+Shift+R` opens the review sheet at phone width, `Alt+1` selects the Files tab.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Preconditions: phone width. Remove prior `phone-created.md`/`phone-folder` fixture entries before repeating.

`files-create.test.tsx` creates a file and a folder from the header with the keyboard at phone width, and refuses a name that exists. `files-context-menu.test.tsx` creates entries from a folder's menu with a typed name, the default name, a blur, an empty name and Escape, also while the folder is still being read, and holds a create that will be refused.

Not in the tests:

- The new file opens: its heading shows the full relative path and the browser title only the basename. It is empty on disk (`wc -c`).
- After a reload, created entries are still in the tree.

When creating a name that already exists in a lazily loaded folder, hold the file POST before sending it. Submitting the name must not open the existing file or close the Files sheet while the request is pending. Release it: the duplicate-path error appears and the existing content is unchanged. Pierre model rename/move selection is not a user open action.

## Gotchas

- Name fields commit on blur, even with the default name; Escape cancels. Invalid names show Invalid name in Notifications: `/` gives `Name cannot include "/".`; duplicates give `"phone-created.md" already exists.` Invalid submission removes the inline row and keeps the sheet open; do not press Escape afterward unless closing the sheet.
- Existing untitled/new-folder paths change defaults to untitled-2/new-folder-2: match `/^Rename /`. The + trigger disables during writes.
