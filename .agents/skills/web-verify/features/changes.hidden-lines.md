# changes.hidden-lines

The gap between two parts of a diff says how many lines it hides, such as "13 unmodified lines", and opens them in place. It works for uncommitted, branch and commit diffs, not in the Walkthrough. Opened lines stay open while the same file keeps changing. A comment on an opened line is saved as a comment on the file. A file that has changed since its diff was read is never opened with the newer lines: a notice says so, and the new diff arrives by itself.

## How to get to it (user POV)

- Any diff with a gap → click "N unmodified lines", or an arrow beside it to open part of a long gap.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
seq -f 'line %g' 60 > "$REPO/long.txt"
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add a long file"
sed -i 's/^line 20$/twenty/; s/^line 40$/forty/' "$REPO/long.txt"
```

`changes-open-hidden-lines.test.tsx` opens the gap, rewrites the file while it is open, comments on line 30 and discards line 40. It also checks that a file that changed since its diff was read does not open with newer lines. `files-read-file-version.integration.ts` covers the server read.

Not in the tests: open a gap in a commit and in a branch too.

### Observable proof

Opening the gap sends one `GET /api/worktrees/<worktreeId>/file-version` for each side with status 200. After discarding line 40, `git -C "$REPO" diff` still shows line 20 changed.

## Gotchas

- The gap and its arrows are drawn by the diff library without button roles; click them by text.
