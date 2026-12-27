# projects.rename

Renaming a project from the navigator's project-header action menu changes only its label: the navigator and the tab title show the new name and the server keeps it; nothing on disk changes, and a blank name is refused.

## How to get to it (user POV)

- Sidebar (phone width: `Toggle Sidebar` first, or `ControlOrMeta+b`) → activate `Project actions: <project> · <computer>` → `Rename project` → dialog "Rename project" → textbox `Name` → `Rename` (or `Enter`; `Cancel` closes).
- Desktop shell: a remote computer's project header, identified by its visible computer badge, has the same `Rename project` item; the dialog sends the rename to that computer. If the computer stops answering or accepting this app while the dialog is open, the dialog shows its status and reason (e.g. "Needs pairing. It no longer accepts this app. …") and `Rename` is disabled; an unavailable computer can retain its last known projects; the existing action guards still refuse changes until it reconnects.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`projects-rename.test.tsx` renames the project from its actions menu by keyboard and refuses an empty name; `projects-open-remote.desktop.e2e.ts` renames one on another computer. Not in the tests:

1. The dialog opens with textbox "Name" focused and holding the current name.
2. After renaming, the tab title reads "Walkthrough — <new name>", also after a reload.

### Observable proof

Reload retains new label; PATCH/200; `ls "$REPO/.."` still contains repository.

## Gotchas

- Rename back to repository before other maps. Names are trimmed/length-limited; control characters give “Expected a name without control characters”.
