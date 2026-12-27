# git-actions.discard

Discarding a changed file returns it to the last commit and the toast's Restore brings the change back; a file that changed on disk after the discard dialog opened is refused and keeps its newer text.

Discarded files, hunks and renames remain available in Git actions until they are restored (the ten latest files). Their full-label and description tooltips let one Escape close the menu and return focus to Git actions; reopening the menu still lets the developer restore the discarded change.

## How to get to it (user POV)

- Button "Side panel" (phone width; `Alt+Shift+R` toggles it) → Changes → button "README.md · unstaged" opens the change document → its header button "Discard changes to README.md" → alertdialog "Discard README.md?" → button "Discard".
- Right-click the row "README.md · unstaged" in the review sheet → menuitem "Discard" → the same alertdialog.
- After a discard, the toast "Discarded README.md" carries button "Restore" for 10 s (`DISCARD_RESTORE_TOAST_MS`).

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

a fresh instance has README.md modified ("# Sample repository\n\nA change to review.\n" over the committed "# Sample repository\n").

`git-actions-discard.test.tsx` discards README.md and restores it, and refuses to discard a file that changed after the dialog opened. `git-actions-discarded-menu.test.tsx` restores a discarded rename from Git actions, and closes the menu with one Escape.

Not in the tests:

- The dialog reads "The file goes back to the last commit. You can restore the changes." For an untracked file it reads "The new file is deleted. You can restore it."
- After Discard, the document reads "This change is no longer present." and the Git button is a disabled "Commit" until Restore.
- "Look again" closes the refused dialog and the change document shows the newer text.

### Observable proof

Read disk after discard/restore/refusal. Record action requests including recovery `stash-pop`.

For discarded hunks and renames, open Git actions and focus a restore row with the keyboard, then reveal its description with the pointer. In each case, press Escape once and confirm the menu closes and Git actions regains focus. Repeat with a long path at 1440 and 414, in light and dark, then reopen and restore the change; verify the restored bytes and Git index independently.

## Gotchas

- Restore expires after 10 seconds; click it immediately after Discard. Snapshot row names after staging: change scopes alter the accessible name.
- For stale refusal, write disk only after opening the confirmation. Restore README’s change before repeating without Restore.
