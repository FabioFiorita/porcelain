# git-actions.suggested-step

The Git button (group "Git controls", left of Git actions) suggests the next step: Commit while anything changed, then Pull, then Push, and, once nothing is left to commit, pull or push, Apply stash for a waiting stash (never for a file the developer discarded); following it brings the stashed changes back and keeps the stash.

Pull works before the user visits Settings: a new computer starts with merge. A confirmed rebase preference is honored. Unreadable settings still show their read failure; no upstream, detached HEAD and in-progress operations retain their Git-specific reasons. Local changes do not block Pull: Git pulls around unrelated ones and refuses, leaving every file as it was, when the pull would touch them. A rebasing Pull still asks for a clean worktree.

## How to get to it (user POV)

- The Git button in group "Git controls": its accessible name is the suggestion ("Commit", "Pull", "Push", "Apply stash"); with nothing to suggest it reads "Commit" and is disabled with the hint "Nothing to commit, pull or push.", or, on a branch with no link, "Nothing to commit. This branch is not linked to a remote yet. Push it from Git actions."
- Apply stash opens dialog "Apply stash" (combobox "Stash", checkbox "Restore staged changes", button "Apply stash"). The Git actions menu has no Apply stash entry; only the suggestion offers it.

## Driving it with browser

Preconditions: [surface baseline](README.md).

`git-actions-suggested-step.test.tsx` stashes the change, applies it with the suggested "Apply stash" button and checks that the stash is kept and "Apply stash" is gone. Not in the test: the button reads "Commit" again.

### Observable proof

Read README ending A change to review. and retained `stash@{0}: On main: Porcelain review`; Apply keeps the stash.

### First-use Pull

On the disposable fixture only, commit its sample changes and clone it to a bare remote. Configure that absolute local remote as origin and its main branch as upstream. From an independent clone, commit and push a new file. Do not change Settings as setup.

1. Git actions → Fetch. Expect success; independently confirm origin/main advanced while HEAD and worktree stayed unchanged.
2. The primary button now reads Pull. Click it. Expect success without a Settings visit; independently compare HEAD with the bare remote ref and read the new file on disk.
3. Confirm `GET /api/review-git-settings` still answers revision 0: pulling saved no preference.

The shared strategy rule is covered by `packages/client/src/features/preferences/rules/review-git-settings.spec.ts`; the complete remote journey requires the independent live readbacks above.

### New commits on the remote

While a worktree is open on any device, the server looks at its branch on the remote within ten seconds and then at most every five minutes. It fetches only when the remote moved, and only the remote branch changes: never HEAD, the checked-out branch or a file.

1. With the bare remote above and the worktree open, push a commit from the independent clone and reload after the last check is five minutes old (or open the worktree for the first time after the push). Without pressing Fetch, the primary button becomes Pull and the menu says the branch is behind. `git rev-parse HEAD` and `git status` answer as before.
2. Set `core.sshCommand` to a script named `ssh` that prints `Permission denied (publickey).` and fails, and the remote to an SSH address. The script runs once with `BatchMode=yes`; nothing appears on screen and it does not run again until a Fetch, Pull or Push by hand succeeds.
3. Settings → Changes & Git → Look for new commits off: nothing contacts the remote until Fetch is pressed.

Automated coverage: `check-remote.spec.ts`, `check-open-remotes.spec.ts`.

## Gotchas

- The modal Apply stash button shares the page trigger name, but hides the page. Scope the dialog if needed.
- Apply keeps the stash; `git -C "$REPO" stash drop` restores the expected Commit primary action.
