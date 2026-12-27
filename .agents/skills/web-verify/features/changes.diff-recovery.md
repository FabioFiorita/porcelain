# changes.diff-recovery

When a file changes on disk after the page read the change list but before its diff request reaches the server, the server refuses the diff with 409 (worktree changed); the page then refreshes the change list once and shows the new diff, never leaving "Loading changes…" or "The changes in this document could not be read." behind.

## How to get to it (user POV)

- Workspace → button "Side panel" → button "All changes" or a change row such as "README.md · unstaged", while another writer (an agent, an editor) rewrites the file at that moment. There is no control of its own; it is how every uncommitted diff document recovers.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

A second tracked change makes the single-file README.md document a different diff request from the All changes one:

```sh
printf 'A second committed file.\n' > "$REPO/second.md"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add a second file"
printf 'A second changed file.\n' > "$REPO/second.md"
printf '# Sample repository\n\nAn earlier change to review.\n' > "$REPO/README.md"
```

The race needs the README.md diff request to reach the server only after the rewrite, and the page must not hear of the rewrite first: the HTTP hold keeps the diff requests waiting and the live outage keeps the live update away.

`changes-diff-recovery.test.tsx` holds a diff request in All changes until the file was rewritten, then checks one 409, one changes read and one successful diff read, and the new text.

Not in the test, drive with the live connection down:

1. Open `All changes`, reopen the side panel, then hold matching `POST /api/worktrees/:worktreeId/changes/diffs` requests before they reach the server (see [routing recipes and per-map instructions](../references/failure-injection.md))
2. Click button `README.md · unstaged`, then drop the live WebSocket and reject reconnects
   Expect: while the diff request waits the document shows no loading words or placeholder.
3. On disk: `printf '# Sample repository\n\nA newer change to review.\n' > "$REPO/README.md"`, then release the held requests
   Expect: "A newer change to review." shows with the live connection still down. `[FAILED] net::ERR_ABORTED` diff lines are requests the page cancelled itself.
4. Restore the live WebSocket
   Expect: the reconnect reads the list and the diff once more, both 200.

### Observable proof

New diff text appears with neither failure notice and no failed diff request left pending.

## Gotchas

- Hold both the diff read and live traffic; a diff-only hold can be cancelled by a live refresh. Release within 15 seconds to avoid proving timeout instead.
- “The changes in this document could not be read.”/Try again after rewrite is a failure of this journey, even if retry works.
- add --all commits initial README; the later README is the deliberate rewrite.
