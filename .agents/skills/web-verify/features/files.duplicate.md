# files.duplicate

Duplicating a file writes a copy beside it, named `<stem> copy<extension>` (then `<stem> copy 2<extension>` and so on), and opens the copy. It runs from the file's menu, or with Mod+D on the open file while the Files panel is open. The keyboard shortcuts dialog states this requirement.

## How to get to it (user POV)

- Review (phone width) → tab Files → right-click a file row → menuitem "Duplicate".
- Review → tab Files → right-click a row under "Pinned" → menuitem "Duplicate".
- `Mod+D` (`ControlOrMeta+d` with the browser driver) duplicates the file open as a file document while the Files tree is mounted.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load:

```sh
printf 'Notes to copy\n' > "$REPO/notes.md"
```

`files-duplicate.test.tsx` duplicates notes.md from its menu, then the open copy with Mod+D, and reads every copy.

Not in the test:

- At phone width the review sheet closes when a copy opens. Reopen it before `ControlOrMeta+d`.
- `ControlOrMeta+/` opens Keyboard shortcuts, where the Ctrl+D row says "Duplicate the open file (Files panel open)".

### Observable proof

Read all copies and original independently: copies retain original text and each newly opened copy sets the title.

## Gotchas

- Mod+D requires focus outside editable fields, an open Files tree (phone sheet), and a file document (`entry=file:`), not a changed-file diff (`entry=change:`). Duplicate, quick-open and Open file produce file documents.
- Repeated runs choose notes copy 2.md. Reset with `rm -f "$REPO"/notes\ copy*.md`.
