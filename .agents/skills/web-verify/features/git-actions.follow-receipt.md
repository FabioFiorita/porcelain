# git-actions.follow-receipt

A Git action that settles while the live connection is down stays in progress ("Committing…", "Working…") until the app reconnects; then the app reads the action's receipt. A success closes the dialog with a notice; a refusal stays in the dialog with its reason.

## How to get to it (user POV)

- Commit → Commit selected files, or Git actions → Pop stash → Pop stash, while the live connection is down (network blip, phone asleep); the outcome appears once it reconnects.
- On every reconnect the app reads `GET …/git/receipts/:requestId` for each action it still follows. Reloading the page forgets the action; Git itself keeps running on the server.

## Driving it with browser

Preconditions: [surface baseline](README.md).

Keep live traffic offline through a refused reconnect, then restore and wait for the page to reconnect (up to 15 seconds; backoff can reach 10 seconds).

`git-actions-follow-receipt.test.tsx` commits and pops a refused stash while the live connection is down, and reads each outcome after it returns.

By hand, drop the live WebSocket and reject reconnects (see [routing recipes and per-map instructions](../references/failure-injection.md)) after the dialog is open and before submitting. After the restore, `GET /api/worktrees/<id>/git/receipts/<requestId>` answers 200, and `$C server receipt <requestId>` prints the action and its state.

### Observable proof

While live traffic is down, completed Git still shows disabled Committing…/Working…. Restore after a refused reconnect, then confirm the dialog closed with its notice, or the pop refusal with README untouched.

## Gotchas

- Without the live outage the outcome arrives over the live connection at once and the receipt path is never taken.
- The refused pop leaves a stash and a modified README.md behind; `git -C "$REPO" stash drop` and `git -C "$REPO" checkout README.md` reset it, or start a fresh instance.

### Lost response and manual recovery

- If the action response is lost, open the progress box and choose Check outcome. It reads the retained request's receipt using GET; it never submits the write again. A running receipt remains followed until terminal completion and keeps another submission blocked. When the server restarted and no longer knows the action, the form says it lost track of it and accepts a new submission.
- Fetch/Pull/Push interruption says outcome not confirmed; a conflicted receipt asks for conflict resolution. Only a known rejection says did not run.
- In Use groups, lose the first response while holding live traffic, independently read the first commit, then Check outcome. Commit 1 becomes committed. After three rejected socket reconnections, restore transport with a browser online signal and continue: only the remaining group submits, using the recovered HEAD. Independent log, parent and file readbacks must match the two groups exactly once. This case verifies receipt recovery across a network-return hint; the live domain tests independently cover reconnect backoff.
- Automated recovery coverage also lives in `git-actions-recover-groups.test.tsx` and `git-actions-push.test.tsx`.
