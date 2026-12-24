# git-actions.commit-branch-moved

A commit expects the branch the dialog looked at when it opened: if the worktree switches to another branch afterwards, even one on the same commit, the server refuses the commit because the files changed after the dialog looked at them and nothing is committed.

## How to get to it (user POV)

- Group "Git controls" → button "Commit" → dialog "Commit changes" → textbox "Message" → button "Commit selected files", with the branch switched on disk while the dialog is open.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

None. The branch switch happens on disk AFTER the dialog opens; switching before opening the dialog makes the commit succeed on the new branch instead.

`git-actions-commit-branch-moved.test.tsx` opens the dialog, switches branch on disk and checks the refusal, the unchanged history and the branch.

Not in the test: after the refusal the dialog offers "Look again" and "Commit selected files" is disabled.

### Observable proof

Read Git: branch journey-moved still has Initial commit. Action returns a rejected receipt with `CHANGED_SINCE_LOOKED`, not an HTTP error.

## Gotchas

- Open the dialog before switching branches: its displayed branch updates, but the original expectation must still refuse the commit.
- Look again refreshes the expectation and can commit on journey-moved. Reset with `git -C "$REPO" switch main`.
