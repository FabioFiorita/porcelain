# files.editor-reopen

Closing a file's tab while editing saves the draft, and opening the file again starts a fresh editor on the saved text. While one pane edits a file, the same file opened in the other pane cannot start a second editor.

## How to get to it (user POV)

- Review → Files → right-click a changed file → Open file → Edit → close the tab (`Close <name>` on the tab, the tab's context menu Close, or `Alt+W`) → open the file again the same way.
- Right-click a document tab → "Open to the side" (or `Alt+\`) opens the same file in the second pane; its Edit button is disabled with the title "Editing in another pane".

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

the sample `README.md` is modified, so the tree menu offers "Open file".

`files-editor-reopen.test.tsx` closes the tab with a draft and edits the file again, opens the file to the side, starts Edit in one pane and checks that the other pane's Edit is disabled, and gives Mod+S to the editor in use when two are open.

Not in the test: without a page load, the reopened file offers "Edit", not "Resume edit". In split view the other pane's disabled "Edit" has the title "Editing in another pane".

### Observable proof

Read disk after both saves/reopen; verify Saves as you pause on retained text. In split mode only the other pane’s Edit is disabled.

## Gotchas

- With the file open in both panes there are two "Edit" buttons; scope the click to one pane with region "Left pane" (or "Right pane"). Starting Edit before "Open to the side" does not work: going from one pane to two remounts the left pane, which ends its edit session (the draft is saved) and leaves both "Edit" buttons enabled.
- Once split, every address that exists in both panes ("Close README.md", tab "/README.md/", "Edit") needs the same pane scope. Reset with `$C stop` and `$C start` (then pair again); the saved tab layout survives a full reload of `/`.
- The menu item name carries its shortcut text, so match it with `/Open to the side/`.
- Saves rewrite the sample `README.md`; restore it with `printf '# Sample repository\n\nA change to review.\n' > "$REPO/README.md"`.
