# git-actions.stash

Stashing sets the changes aside and popping the stash brings them back and drops it. The dialog closes when Git is done and a notice names the stash. Popping over a file changed since is refused with a plain explanation, and the stash is kept. If a file changes while the Pop dialog is open, submitting is refused with one line naming it ("<file> changed after this was read. Look again before trying.") and Look again is the only action. A stash dialog opened again starts fresh, without the previous run's outcome, but with the message typed in it if nothing was stashed yet.

## How to get to it (user POV)

- Git actions → menuitem "Stash changes" (description "Set aside local changes") → dialog "Stash changes": textbox "Message" (prefilled "Porcelain review"), checkbox "Include new files" (checked) → button "Stash changes".
- Git actions → menuitem "Pop stash" (description "Restore, then remove a stash") → dialog "Pop stash": combobox "Stash", checkbox "Restore staged changes" → button "Pop stash". Disabled with "No stash is available." when there is none.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`git-actions-stash.test.tsx` stashes and pops, reopens both dialogs after a run, refuses a pop over a file changed since, and refuses one when a file changed while the dialog was open.

### Observable proof

Read stash message, disappearance and restored README after pop. On refused pop, both Changed while the stash was set aside and `stash@{0}: On main: Porcelain review` remain.

## Gotchas

- The menuitem names start with the label and continue with the description, so address them by `/^Stash changes/` and `/^Pop stash/`. While a dialog is open the page behind it is hidden from the accessibility tree, so button "Stash changes" or "Pop stash" resolves to the dialog's button only.
- Escape closes the dialog only while no action is running; a refusal or a conflict keeps it open.

- A refused pop leaves a stash and a modified README.md; reset with `git -C "$REPO" checkout README.md && git -C "$REPO" stash pop`, or start a fresh instance.
- A reopened dialog shows an earlier outcome only while that action is still running or unconfirmed (then with "Check outcome"); a settled one is not shown again.

- When the server restarted and no longer knows the action, the form says "Git stopped before Porcelain could confirm the result." and accepts a new submission. Check outcome makes no new Git write.
