# files.edit

Editing a file in the browser writes it to disk: after a 3 second pause in typing, on `Mod+S`, on Done, and when its tab closes while still editing.

## How to get to it (user POV)

- Review (phone) → Files tab, or the rail's Files button (desktop) → right-click a changed file → Open file → Edit (pencil button in the file toolbar; its label is "Resume edit" when an unsaved draft is kept).
- For an unchanged file the tree menu item is "Open" instead of "Open file"; a single click on a changed (non-image, non-HTML) file opens its diff, not the file.
- In the editor: `Mod+S` saves now; Done saves and leaves the editor; closing the tab (`Close <name>` on the tab, or `Alt+W`) saves; moving focus out of the editor saves.
- `Escape` closes editor search or clears a selection. From a single caret with search closed, `Escape` moves focus to Done. Press `Enter` to finish or continue to the other controls. `Tab` and `Shift+Tab` indent and outdent while the code field is focused.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

the sample repository's `README.md` is already modified, so the tree menu offers "Open file".

`files-edit.test.tsx` saves with a pause, Mod+S, Done and closing the tab, reading the file and counting one write each time. It also covers Escape in the editor and a Markdown file edited from Preview.

Not in the test: a changed file shows "This file has uncommitted changes. What you save is added to them."; typing shows "Unsaved changes", then "Saved". A slow first open may show one small spinner labelled "Opening the editor".

### Observable proof

Check disk after pause, shortcut, Done and tab-close saves; each POST answers 200. Reload/reopen: last marker remains.

## Gotchas

- Autosave waits three seconds after the last edit; each edit restarts it. Mod+S with editor focus or Done saves immediately.
- Per-worktree tabs survive reload and can duplicate names/splits: close leftovers or reset the instance before the recipe.
- A text file over 1 MiB shows its first 512 KB as source (less when a line is longer than 10,000 characters), with a line above the code that says its size. That view has no Edit and takes no comments. A search result past the cut lands on the last line shown.
