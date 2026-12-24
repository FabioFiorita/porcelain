# git-actions.commit

The Commit dialog commits the selected changed files with a typed message, and that commit becomes the newest commit of the real repository.

## How to get to it (user POV)

- Workspace header, group "Git controls" → button "Commit" (the primary Git button; its name is "Commit" whenever there are changes to commit).
- Group "Git controls" → button "Git actions" → menuitem "Commit… Commit selected files" (address it with name `/^Commit…/`).
- Inside the dialog, `ControlOrMeta+Enter` with focus in the form submits it, like the button "Commit selected files".

## Driving it with browser

Preconditions: [surface baseline](README.md).

Preconditions: fresh README.md is modified/unstaged; no fixture commit is needed. This flow works at desktop or phone width.

1. Open `/` → Git controls → Commit. Expect Commit changes over the stock dimmed backdrop, branch main, Single commit selected, Amend last present (Use groups is hidden without a coding CLI), README.md (1 of 1), empty Message with focus in it, and disabled Commit selected files. A closed mobile sidebar must not suppress this backdrop; Escape returns to the original workspace control.
   Click Edit to choose files with the stock checkbox. Excluded files must remain uncommitted; the checkbox row and Space toggle the same selection.
2. Type a message and click Commit selected files. The dialog closes by itself, a notice says Committed with the subject, and Changes no longer lists README. Repeat with another disk change through Git actions → /^Commit…/.
3. The action POST answers 202, then its receipt turns terminal. Compare the final subject and the clean tree independently.

`git-actions-commit-draft.test.tsx` covers the typed message, the focus in Message, the submit button, Mod+Enter, and typed commit, amend and stash messages that wait for the dialog to open again. `git-actions-draft-commit.test.tsx` leaves an excluded file uncommitted.

A typed message waits in the dialog, per worktree and on this device, through Escape, a reload or a change of worktree, until the commit works or it is cleared. An amend message waits only while the last commit is the one it was typed for. A generated message waits only once it is edited, because an unedited draft belongs to the files it was generated from. Messages in Use groups and the choice of files are not kept.

## Gotchas

- After commit, Commit is disabled with Nothing to commit. Rewrite README with the fixture change before repeating.
- New disk changes after the dialog opens need refusal/Look again. Escape closes only when idle.

Check the Git actions menu from the workspace header itself. Open it, scroll to a lower action and select it. Reopen and dismiss it once with Escape and once with an outside click. The menu should remain above the workspace and return focus to its trigger when dismissed by Escape.
