# reviews.mark-file

A changed file's reviewed control in its diff header marks it reviewed at its current fingerprint and unmarks it again; the control's name flips and the server keeps each change.

## How to get to it (user POV)

- In any diff header (the Walkthrough tab, All changes, a single change tab): button "Mark README.md as reviewed" → "Unmark README.md as unreviewed"; a file changed since it was marked shows "Mark changed README.md as reviewed".
- Shortcut `R` (listed as "Toggle reviewed" in the shortcuts dialog, `Mod+/`): toggles the focused entry of the active code document. It is ignored while focus is in a text field. `J` / `K` move the focused entry.
- The review sidebar's changed-file row (button "README.md · unstaged") offers it on right-click: menuitem "Mark as reviewed" / "Unmark as reviewed" (see `reviews.changed-file-menu`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

`reviews-mark-file.test.tsx` marks and unmarks README.md with its button. Not in the test: press `r` twice. The shortcut marks the focused entry, then unmarks it.

### Observable proof

Read marks after each toggle; reload after marking preserves Unmark README.md as unreviewed. PUT/DELETE answer 200.

## Gotchas

- Press lowercase r outside text fields; Escape a composer first. It targets the focused pane/document/entry; J/K, line clicks and header toggles move the entry.
- A mark shows before the server answers; read the server for the saved state. Wait for diff load after toolbar; leave README unmarked afterward.
