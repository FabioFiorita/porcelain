---
screen: /walkthrough
selectors:
  - 'Worktrees'
  - 'Worktrees by project'
  - 'Search worktrees'
  - 'Filter worktrees'
  - 'Clear filters'
  - 'Move to top'
  - 'Move up'
  - 'Move down'
  - 'Open pull request #'
  - 'No matching worktrees'
  - 'No computers paired'
  - 'Add computer'
  - 'current'
  - 'Remove from Porcelain'
  - 'Read projects again'
tests:
  - packages/client/src/features/projects/rules/worktree-navigator.spec.ts
  - packages/client/src/features/projects/store/worktree-navigator.spec.ts
  - packages/client/src/features/projects/queries/worktree-navigator.spec.ts
  - packages/client/src/features/projects/rules/workspace-choices.spec.ts
  - packages/client/src/features/projects/rules/workspace-selection.spec.ts
  - packages/client/src/features/projects/queries/inventory-state.spec.ts
  - packages/git/src/actions/commands/cleanup-worktree.spec.ts
  - packages/client/src/features/projects/rules/worktree-actions.spec.ts
  - apps/mobile/src/features/projects/rules/worktree-row.spec.ts
  - packages/client/src/features/projects/store/worktree-snapshot.spec.ts
  - apps/mobile/src/features/projects/rules/worktree-action-selection.spec.ts
  - packages/client/src/features/projects/rules/navigator-rows.spec.ts
  - apps/mobile/spec/screens/worktrees.spec.tsx
  - apps/mobile/spec/screens/worktree-rows.spec.tsx
api:
  - POST /api/projects/:projectId/pull-requests/:number/archive
  - POST /api/worktrees/:worktreeId/delete
  - POST /api/worktrees/:worktreeId/git/actions
  - GET /api/projects/:projectId/pull-requests/:number
  - GET /api/projects/:projectId/pull-requests/:number/checks
  - GET /api/worktrees/:worktreeId/git/status
  - POST /api/inventory/refresh
  - GET /api/inventory
  - POST /api/live/tickets
  - GET /api/live
  - GET /api/worktrees/:worktreeId/git/receipts/:requestId
---

# projects.worktrees

Worktrees is the drawer beside the sections ([shell](app.shell.md)): swipe right, the header sidebar button or the worktree title opens it, a landscape Android tablet keeps it pinned beside the section rail, and it opens by itself on a launch with no worktree chosen. Choosing a worktree closes it and every tab follows. Search and the Filter control beside it (Computers, Projects, Clear filters; a dot marks an active filter) narrow one list of current checkouts; there is no Reviews tab, saved-review row or review-state filter.

After a successful read, the phone saves display rows for the paired computer. On a cold launch, Worktrees can show saved rows in the same project groups with the same Filter control. Saved rows and their project actions are disabled. Saved search uses titles and branch names. Full path search uses live inventory. Screen readers announce saved rows as Saved. Live rows replace the saved rows when inventory arrives. Forgetting the computer removes its snapshot.

To verify, open Worktrees once against a disposable paired computer, hold the server response, then cold-launch the same app profile. Check the project heading, Filter control and disabled saved rows. A computer whose rows are saved shows as offline in a footer notice that opens Computers. Release the server and confirm those rows become interactive in the same groups. Open the main worktree and return with Back. Repeat after Forget and confirm the saved rows are gone.

A project with one available main checkout opens directly from its compact row: the project name with its uncommitted count and age, a second line with its Walkthrough or PR title, and its PR number at the end of the row. Project actions remain beside it and checkout actions stay on long press. Other projects are collapsible; a collapsed heading summarizes its uncommitted files and marks failing checks with a red dot. Each project menu moves it to the top, up or down, and the order is saved with the preferences. Projects with matching Git origins across computers share a heading, and their rows sit under quiet computer labels; a project on one computer, or a filter to one computer, shows no label. Tapping a computer icon on a shared heading opens that computer’s named project menu. Projects with missing or ambiguous origins keep their own headings. Under each computer label, main comes first, then the worktrees with the most recent head commit and undated branches by name; the first paired computer's label comes first. A row's first line is its branch, with a conventional prefix such as `feat/` dimmed, and the age of its head commit. A second line appears only when there is something to say: the Walkthrough title, else PR title, then the uncommitted count. The PR number sits at the end of the row, in red when its checks fail, as its own full-height target beside the text. Tapping it opens the PR without choosing the checkout; tapping the branch or title chooses the checkout. A checkout whose folder is unavailable does not open but keeps its accessibility label, and its PR number and accessibility action still open the PR. A saved row from an offline computer does not open, keeps its label with Saved, and shows no PR. On the main checkout only an open PR counts: a merged or closed PR's number, title and Walkthroughs leave the row. Main, detached state, project and computer remain in accessibility labels. Live detached rows also include the full path. Changes show a quiet count labelled uncommitted on the second line. Nothing shows while the first count is read or when a read fails with no earlier count; that failed read adds Retry changes to the row's long-press menu. When a later refresh fails, the last count stays. The count does not describe committed branch changes. PR numbers and checks use lightweight GitHub reads; full PR content loads only when opened.

Pair two disposable computers with matching origins. Under the shared heading, check that each computer's label holds its main checkout first and then its newest topic, with the first paired computer's label on top. Keyboard navigation follows the displayed order. Open each main checkout from under its computer label and return to the drawer. Tap each computer icon and check the menu identifies the right computer. Collapse the shared heading, check its summary, and reopen it. Open a separate single-checkout project directly from its compact row, and open its PR from the column at the end of the row. Move a project to the top and relaunch to see the order kept. Select a worktree, open Walkthrough or Changes, Files and History, and return through native Back. Settings, computer pairing and the Filter control remain reachable. An old open/reviews link returns to Worktrees. Verify phone plus Android tablet in landscape and portrait, including the list beside content in landscape and over it in portrait (see [Worktree](projects.worktree.md) step 6), search, collapse state, selected row, long names and larger text. Report iOS separately.

Long-press a row for Copy path, Switch branch and (except main) Delete. Opening another row's actions preserves selection. Switch labels current and checked-out-elsewhere branches, and a lost response recovers through the same durable request. Deletion uses current computer settings for its initial switches and a fresh guarded preview. Dirty/unpushed work requires acknowledgement. Main/default branches remain protected. Confirm only in disposable fixtures and read Git and filesystem state independently. Removing the selected checkout moves to a surviving main checkout; removing another checkout preserves selection.
