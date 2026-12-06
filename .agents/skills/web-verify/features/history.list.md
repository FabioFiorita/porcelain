---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Merge commit'
  - 'Commit graph'
  - 'Open graph'
  - 'Start of history.'
  - 'Search commits'
  - 'Search older commits'
  - 'No commits match.'
tests:
  - apps/web/spec/integration/history-list.test.tsx
  - apps/web/spec/integration/history-search.test.tsx
  - packages/client/src/features/history/rules/search.spec.ts
  - packages/client/src/features/history/commands/search-older-commits.spec.ts
  - apps/web/spec/integration/history-keyboard.test.tsx
  - apps/web/spec/integration/history-return.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
---

# history.list

The History list gives each commit one row with its message, 7-character id, author, relative age and ref chips, drawn on its graph line in a list named "Commits" (the full graph is a separate document behind "Open graph" at the bottom of the panel), and marks a merge commit with a merge icon.

## How to get to it (user POV)

- Phone width: button "Side panel" → sheet "Worktree review" → tab "History".
- Desktop width (1280 px and wider): button "History" in the rail (navigation "Side panel"); the panel "Review sidebar" opens on it.
- Shortcut `Alt+3` opens History (the docked panel on desktop, the sheet at phone width); URL `?surface=history`.

## Driving it with browser

Preconditions: [surface baseline](README.md).

### Setup

A long subject on main and a branch merged back with a merge commit:

```sh
git -C "$REPO" switch -c topic
printf '# Topic\n' > "$REPO/topic.md"
git -C "$REPO" add --all
git -C "$REPO" commit -m "Add the topic notes"
git -C "$REPO" switch main
printf '# Steps\n' > "$REPO/steps.md"
git -C "$REPO" add --all
git -C "$REPO" commit -m "Describe every step the reviewer takes before approving the change"
git -C "$REPO" merge --no-ff --no-edit topic
git -C "$REPO" log -1 --format='%s %p'
```

The last line prints `Merge branch 'topic'` and two parent ids.

1. Click button `Side panel`
   Expect: dialog "Worktree review" with tabs "Files", "Changes", "History".
2. Click tab `History`
   Look for, in the snapshot of the sheet:
   - four row buttons, the merge first (the two commits made in the same second may come in either order, a live run showed "Add the topic notes" above "Describe every step…"): one starting "Merge commit Merge branch 'topic'" that holds img "Merge commit" and the chip "main"; one starting "Describe every step the reviewer takes before approving the change" with that whole subject as text and no img "Merge commit"; one starting "Add the topic notes" with the chip "topic"; one starting "Initial commit";
   - each row's name goes on with the 7-character id, "Porcelain Development" and the age;
   - region "Branch" naming the branch above the list; list "Commits"; no list "Commit graph"; text "Start of history." after the last row; button "Open graph" at the bottom of the panel.

### Ref identity and colliding names

1. In the disposable repository, tag the current commit with the checked-out branch's name, then make another commit on that branch.
2. Open History and Graph. Expect: the branch chip on the newest commit uses the current-branch colour; the same-named tag on the older commit stays neutral. A remote branch with the same display name also stays neutral.
3. Add a local branch and tag with the same name on one commit. Expect: tag chips have a small tag icon, including in the overflow popover at phone width; branch chips have no tag icon. Both chips remain reachable; only a local branch matching the full checked-out branch ref is current.
4. Check out a commit detached. Expect: Graph keeps its separate HEAD marker and no branch or tag receives current-branch colour. Internal Porcelain refs stay hidden.

### Observable proof

Compare four subjects/order/short IDs/ref chips with `git -C "$REPO" log --format="%h %s %D" --decorate-refs="refs/*"`.

Automated coverage: `history-list.test.tsx`.

### Older pages and return

Load more than one page, select an older commit, switch to Files and back to History. The same loaded depth, selected OID and reading offset remain. A refresh rereads current data to the remembered depth rather than retaining hidden live reads. Compare the complete loaded OID order with Git and verify the graph prefix keeps its row and lane identity as older pages append. A rewritten continuation explicitly resets the list; shallow and wide boundaries remain distinct from the real start.

### Search commits

The list draws only the rows near the view, so browser find-in-page misses most commits; the searchbox "Search commits" above the list is the way to find one. It matches the subject or author name anywhere and the commit id from its start, ignoring case and surrounding spaces, across the loaded commits. While it has text, the list is flat (no graph lines), "Uncommitted changes" is hidden and scrolling no longer loads older pages.

1. With at least two commits and an uncommitted file, type part of one subject. Expect only that row, no "Uncommitted changes".
2. Type a 7-character id in capitals. Expect only that commit.
3. Type text no commit has. In a short history expect the line "No commits match."; with older pages left expect "No matches in the latest N commits." (N is what is loaded) and button "Search older commits", which reads up to ten more pages and stops at the first new match or the start of history.
4. Press Escape (or the searchbox's clear button). Expect the full graph, "Uncommitted changes" and the saved reading position back.

Automated coverage: `history-search.test.tsx`, `search.spec.ts`, `search-older-commits.spec.ts`. Open graph shows the whole graph without the search.

## Gotchas

- Match row names by anchored regex; merge starts with Merge commit. Full long subjects remain accessible despite visual truncation.
- Setup leaves branch/merge/files; reset before another map.

### Panel preference and commit keyboard navigation

On a fresh desktop profile the right panel starts open. Hide it with the rail toggle or Alt+Shift+R, change worktrees, enter Settings and return with Escape, then reload: it stays closed. Show it and repeat: it stays open, including saved-review document workspaces. At 414 px it stays an explicitly opened Review sheet; dismissing that sheet does not change the desktop preference.

With two commits, click the newest row in the docked History list. Its document opens while focus stays on the row. Down selects and focuses the next commit; Up returns to the previous one. Neither end wraps. Alt+Left/Right still steps document tabs. Opening to the side deliberately focuses the destination pane. At phone width selecting a commit closes the sheet and focuses its document tab.

Regressions: `history-keyboard.test.tsx`, `review-panel-preference.test.tsx`.

History starts with the branch, upstream and ahead/behind count when available. The collapsed panel remains scrollable with a long commit list, and Open graph reaches the full graph. In the worktree Change Summary, Recent commits provides another entry to a commit or the graph.
