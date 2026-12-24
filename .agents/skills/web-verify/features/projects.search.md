# projects.search

The sidebar lists projects across the connected computers. The browser shows its own computer; the desktop app can add paired ones. A project whose only worktree is its main checkout is one row that opens it. Any other project has a heading that folds, with its worktrees below: main first, then the five with the most recent commit, then the selected one if it is older. "Show N more" and "Show less" open and close the rest.

Copies of the same repository on several computers share one heading, with a labelled section per computer, this computer first. A project on one computer shows no label.

A worktree row starts with its branch, or its folder when detached, and ends with the age of its last commit. A second line appears only when there is something to say: the Walkthrough or PR title, the uncommitted count, and the PR. The PR is a separate button. On the main checkout only an open PR counts. A folded heading sums the uncommitted files of the rows it would show, with a red dot when a PR's checks failed.

## How to get to it (user POV)

- Toggle Sidebar, or Mod+B. The shortcut works while typing and does nothing behind an open dialog.
- Search worktrees is always visible, with the icon-only Filter worktrees button on its right.
- Each project's ellipsis, Project actions, appears on hover or focus, and always on touch.

## Driving it with browser

Preconditions: [surface baseline](README.md). Run at 1440 and 414 in light and dark.

1. **Order.** Register a project with main and seven other worktrees. Expect main first, five others by most recent commit, and Show 2 more. A new commit moves its worktree up within 30 seconds; editing a file does not.
2. **Rows.** Select each row and check its exact address, with the computer prefix for a remote one. The current row has aria-current=page and a filled background, with no change of weight. Its accessible name and tooltip carry the full branch and path. Long branches shorten in the middle and long titles at the end.
3. **PR.** Click the PR on the second line: its document opens and the selected worktree stays selected. Failed checks turn it red. Tab goes from the row to its PR.
4. **Folding.** The whole heading is the button: its name changes between Collapse and Expand <project> · <computer>. This device keeps folded projects, the sidebar's width and whether it is hidden: reload and expect all three as they were left.
5. **Search.** Search by branch, path, project, computer and PR number. Matches open folded projects for as long as the search lasts. ArrowDown and ArrowUp move to the first and last row. From a row, heading or Show more, the arrows move one stop at a time, and ArrowUp from the first returns to the field. Escape clears the field and keeps it focused. Search and filters start empty after a reload.
6. **Filter.** Tick computers and projects: options within a group add up, groups narrow each other. Nothing ticked shows No matching worktrees. A dot marks an active filter. With one computer chosen, the field reads Search on <computer> and section labels go. Clear filters keeps the search.
7. **Project order.** Drag a heading, or use Move to top, Move up and Move down in Project actions. Reload and expect the same order.
8. **Several computers.** Pair two computers with the same repository, one cloned over HTTPS and one over SSH. Expect one heading and two sections; open a row in each. Disconnect one and reload: its saved rows stay, disabled, and the footer names the offline computer.
9. **Menus.** Right-click a worktree for its actions ([projects.worktree-actions](projects.worktree-actions.md)). Escape from Project actions returns focus to its button.

Only rows on screen read their uncommitted count and checks, and rows shown together share one count request: folded projects and rows behind Show more wait until they are shown.

## Archive a completed pull request

Open a linked PR document: Archive appears after its readable merged/closed state and uses the existing archive dialog, settings confirmation and server protections. The worktree context menu has no Archive item. Cancel deletes nothing. Preserve ignored-file deletion disclosure, explicit dirty/unpushed acknowledgement, main-checkout protection, lock failure explanation and archive selection cleanup. After successful archive, the deleted checkout is absent.

Automated coverage: projects-search.e2e.ts, projects-manage.e2e.ts, projects-retry.e2e.ts, projects-pr-state.e2e.ts, and review-archive.e2e.ts.

## Failed background reads

A failed count, pull-request or inventory read adds nothing to the navigator: no toast, no sentence and no Read again. The row keeps the last value it showed. A worktree never counted shows no trailing count; its context menu still offers Retry changes. When no inventory has ever loaded and nothing is listed, the navigator shows one line, Couldn’t reach Porcelain, with Try again. Write a file in a worktree, then answer the count reads (`GET /api/change-counts`) with 503 and write again: the count stays as it was and no dialog or status text appears; restore and write once more to see the new count. worktree-navigator.spec.ts covers keeping the last count when a later count fails.

For title proof, seed a ready walkthrough and a known PR in the disposable database, read `/api/inventory` back, then search by each title and by its branch. Retain a sidebar screenshot. Matching and aria labels keep the branch identity.
