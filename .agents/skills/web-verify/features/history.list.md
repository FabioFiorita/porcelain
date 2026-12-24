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

`history-list.test.tsx` checks the graph line, the merge icon, ref chips at narrow width, a live commit and Open graph. Not in the test:

- Each row's name goes on with the 7-character id, the author and the age.
- "Start of history." follows the last row, and region "Branch" names the branch above the list.
- The two commits made in the same second may come in either order.

### Ref identity and colliding names

1. In the disposable repository, tag the current commit with the checked-out branch's name, then make another commit on that branch.
2. Open History and Graph. Expect: the branch chip on the newest commit uses the current-branch colour; the same-named tag on the older commit stays neutral. A remote branch with the same display name also stays neutral.
3. Add a local branch and tag with the same name on one commit. Expect: tag chips have a small tag icon, including in the overflow popover at phone width; branch chips have no tag icon. Both chips remain reachable; only a local branch matching the full checked-out branch ref is current.
4. Check out a commit detached. Expect: Graph keeps its separate HEAD marker and no branch or tag receives current-branch colour. Internal Porcelain refs stay hidden.

### Observable proof

Compare four subjects/order/short IDs/ref chips with `git -C "$REPO" log --format="%h %s %D" --decorate-refs="refs/*"`.

### Older pages and return

Load more than one page, select an older commit, switch to Files and back to History. The same loaded depth, selected OID and reading offset remain. A refresh rereads current data to the remembered depth rather than retaining hidden live reads. Compare the complete loaded OID order with Git and verify the graph prefix keeps its row and lane identity as older pages append. A rewritten continuation explicitly resets the list; shallow and wide boundaries remain distinct from the real start.

### Search commits

The list draws only the rows near the view, so browser find-in-page misses most commits; the searchbox "Search commits" above the list is the way to find one. It matches the subject or author name anywhere and the commit id from its start, ignoring case and surrounding spaces, across the loaded commits. While it has text, the list is flat (no graph lines), "Uncommitted changes" is hidden and scrolling no longer loads older pages.

`history-search.test.tsx` searches by subject and by a short id in capitals, finds nothing and presses Escape. Not in the test: with older pages left, text no commit has reads "No matches in the latest N commits." (N is what is loaded) with button "Search older commits", which reads up to ten more pages and stops at the first new match or the start of history. The searchbox's clear button does the same as Escape, and the saved reading position comes back.

`search.spec.ts` and `search-older-commits.spec.ts` cover the matching rules. Open graph shows the whole graph without the search.

## Gotchas

- Match row names by anchored regex; merge starts with Merge commit. Full long subjects remain accessible despite visual truncation.
- Setup leaves branch/merge/files; reset before another map.

### Panel preference and commit keyboard navigation

On a fresh desktop profile the right panel starts open, on Changes when there are changes and on Files when there are none. Hide it with the rail toggle or Alt+Shift+R, change worktrees, enter Settings and return with Escape, then reload: it stays closed. Show it and repeat: it stays open, including saved-review document workspaces. At 414 px it stays an explicitly opened Review sheet; dismissing that sheet does not change the desktop preference.

`history-keyboard.test.tsx` walks the docked list with the arrows and steps document tabs with Alt+Left/Right. Not in the test: Up on the newest commit does not wrap. Opening to the side deliberately focuses the destination pane. At phone width selecting a commit closes the sheet and focuses its document tab.

History starts with the branch, upstream and ahead/behind count when available. The collapsed panel remains scrollable with a long commit list, and Open graph reaches the full graph. In the worktree Change Summary, Recent commits provides another entry to a commit or the graph.
