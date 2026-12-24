# history.browse

History lists the checked-out branch's commits down to "Start of history.", shows a commit made on disk as soon as it lands, and drops it when the worktree switches to a branch without it.

## How to get to it (user POV)

- Phone width: button "Side panel" (top right of the document tabs) opens the sheet "Worktree review" → tab "History".
- Desktop width (1280 px and wider): the review sidebar stands beside the document → tab "History".
- Shortcut `Alt+3` (focus outside a text field) switches the review surface to History; at phone width the sheet still has to be opened with "Side panel".
- URL: `?surface=history` on the workspace route.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

```sh
git -C "$REPO" branch before-commit
```

`history-browse.test.tsx` commits on disk with History open, opens the initial commit from its "before-commit" chip, then switches to that branch and checks that the newer commit leaves the list.

Not in the test: each row goes on with the short id, author, age and ref chips, and the branch name above the list follows the switch.

### Observable proof

Compare live rows with Git after commit and branch switch; commits GET/200 repeats without reload.

## Gotchas

- At phone width close the sheet with Escape before addressing document tabs/Git controls. Rows include subject, short OID, author, age and refs: match `/^Commit made on disk/`.
- Switching branches leaves before-commit; switch main or reset before another map.
