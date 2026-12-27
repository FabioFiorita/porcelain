# files.timeline

A file's timeline lists the commits that changed it, newest first. It follows the file back across a rename and names the path it had then. Opening a commit shows that commit with the file's diff.

## How to get to it (user POV)

- Open a file document (Review → tab Files → click a file row), then button "Timeline" in its toolbar. Below 720 px the label is visually hidden, but the button keeps the name "Timeline".
- Review → tab Files → right-click a file row → menuitem "Show timeline".
- Review → tab Changes → right-click a change row → "Show timeline".

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

Before a full page load. This makes three commits touching the file: the initial commit, a modification, and a rename to `guide.md`.

```sh
git -C "$REPO" -c user.name=Verifier -c user.email=verify@example.invalid commit -am "Explain the change to review"
git -C "$REPO" mv README.md guide.md
git -C "$REPO" -c user.name=Verifier -c user.email=verify@example.invalid commit -m "Move the readme to the guide"
git -C "$REPO" log --follow --format=%s -- guide.md
```

The last line prints `Move the readme to the guide`, `Explain the change to review`, `Initial commit`. The working tree is now clean.

`files-timeline.test.tsx` follows the rename from the "Timeline" button to an older commit's diff, and from "Show timeline" in the tree menu checks the selection and reading position after returning from a commit.

### Observable proof

Compare rows/old paths with `git -C "$REPO" log --follow -- guide.md`.

`reviews-reopen-document.test.tsx` covers opening the same timeline again.

### Older history and return

Create more than 100 commits touching one file, including a rename. Load older commits and compare the complete OID/path sequence with Git. Open an older row, then return through its existing timeline tab: loaded rows, selected commit and reading position remain. Fail a later page and Try again; keep confirmed rows and use the same continuation. A rewritten checkout replaces the old page window with an explicit restart; shallow history names its boundary. The shared query rereads current data to the retained depth when the timeline is reopened, without retaining hidden live subscriptions.

## Gotchas

- Do the git setup before a full reload of `/`. The timeline is not refetched on focus, so commits made after it loads show only after a full reload of `/`.
- After the setup README.md no longer exists, and the working tree is clean, so the Walkthrough tab shows "No changes to review.". Clicking guide.md opens it as a file document, which is the one with the "Timeline" button. A changed file opens as a diff instead.
- A commit row's name starts with its subject and continues with the short id, author and age, so address it with `/^<subject>/`.
- The timeline is a distinct document: its tab is named `Timeline of guide.md`, while the file tab is `guide.md`. Repeating "Timeline" or "Show timeline" focuses the existing timeline tab, including in the other pane, and adds no tab.
