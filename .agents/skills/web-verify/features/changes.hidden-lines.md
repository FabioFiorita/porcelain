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

1. Navigate to `/`, open the side panel, tab `Changes`, and open long.txt
   Expect: text "twenty" and "forty"; no text "line 30"; text "13 unmodified lines".
2. Click text `13 unmodified lines`
   Expect: text "line 30" between the two changes.
3. On disk: `sed -i 's/^line 25$/twenty-five/' "$REPO/long.txt"`
   Expect: text "twenty-five"; "line 30" still visible.
4. Click line number 30, press `C`, write a comment and press `Comment`
   Expect: the comments list shows it on long.txt line 30, not marked outdated.
5. Click line number 40, then `Discard line 40 of long.txt` and confirm
   Expect: on disk line 40 reads "line 40" again and lines 20 and 25 keep their changes.

Repeat step 2 in a commit and in a branch.

### Observable proof

Opening the gap sends one `GET /api/worktrees/<worktreeId>/file-version` for each side with status 200. Disk agrees with step 5.

Automated coverage: `changes-open-hidden-lines.test.tsx`, `files-read-file-version.integration.ts`.

## Gotchas

- The gap and its arrows are drawn by the diff library without button roles; click them by text.
