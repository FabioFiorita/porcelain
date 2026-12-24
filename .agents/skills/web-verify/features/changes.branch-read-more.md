# changes.branch-read-more

The Branch document ("All branch changes") reads diffs for the first 25 files ; "Read N more of <total files>" reads the next window only, keeping the diffs already on screen while it loads.

## How to get to it (user POV)

- Workspace → button "Side panel" → tab "Changes" → tab "Branch" → button "All branch changes" (its name ends with the file count) → at the bottom of the document, button "Read <n> more of <total>" (while further files remain; during a read it keeps its name, shows a spinner and is disabled).

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

26 new notes plus the committed README.md change make 27 branch files, two more than one window:

```sh
git -C "$REPO" switch -c feature
for i in $(seq 0 25); do printf 'note %s\n' "$i" > "$REPO/notes-$(printf %02d "$i").md"; done
git -C "$REPO" add --all && git -C "$REPO" commit -m "Add many notes"
git -C "$REPO" diff --name-only main feature | wc -l   # prints 27
```

`changes-branch-read-more.test.tsx` opens All branch changes, holds the second window, reads to the last file, leaves and returns, then commits another file while reading and checks that the visible line stays where it was.

By hand, hold `POST /api/worktrees/:worktreeId/branch-changes/diffs` (see [routing recipes and per-map instructions](../references/failure-injection.md)) before `Read 2 more of 27` and release it within 15 seconds. The button disappears when this final window is selected; its absence alone does not prove the held request completed.

### Observable proof

Record request bodies: first diff window has 25 files, next only two, both 200. Existing README diff stays visible during the held read.

Before opening the branch document, create an untracked `pending.txt` so the uncommitted notice is present. After reading the last window, select a late file, switch to another document and return. At narrow widths, use Open document list → Branch to return when its tab is clipped. The expanded window, reading place and focused file survive; Reviewed and next/previous shortcuts still address that file. Record the late file text’s Y coordinate relative to the Code content viewport. Remove `pending.txt` before committing one more file while reading. Hold the new range's diff read before release: unchanged fingerprints keep their already-read patches visible, and completion removes the uncommitted notice and preserves the window and the exact visible text coordinate. Raw scrollTop can change with the notice/header height and is not the reading-place promise. Scroll onward to the newly added last diff. A different comparison/base has its own window. Retained patches keep no subscriptions and never stand in for a different fingerprint.

## Gotchas

- Hold the next window before Read more; release within the 15-second timeout. Last files notes-24.md/notes-25.md may be virtualized offscreen; request bodies prove they were read.
- add --all includes README, making 27 files with README first. Setup leaves feature; reset before another map.
