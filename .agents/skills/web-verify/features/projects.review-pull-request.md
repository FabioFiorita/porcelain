---
route: /
selectors:
  - 'Project actions: '
  - 'Review a pull request…'
  - 'Review a pull request'
  - 'Find a pull request'
  - 'Open pull requests'
  - 'Create worktree'
  - 'Open worktree'
tests:
  - apps/server/spec/integration/projects-pull-request-worktree.integration.ts
  - packages/git/src/actions/commands/add-pull-request-worktree.spec.ts
  - packages/projects/src/services/open-pull-request-worktree-service.spec.ts
  - packages/client/src/features/projects/rules/pull-request.spec.ts
api:
  - GET /api/projects/:projectId/pull-requests
  - POST /api/projects/:projectId/pull-requests/:number/worktree
  - POST /api/worktrees/:worktreeId/walkthrough
---

# projects.review-pull-request

A project's three-dot menu → Review a pull request… lists its open pull requests. Choosing one and pressing Create worktree fetches the PR branch and its target from `origin`, checks the branch out at `<repository>-worktrees/<branch with / as ->` beside the main checkout, tracking `origin/<branch>`, and opens that worktree's review, compared against the PR's target branch. A PR that already has a checkout reads "Checked out" and its button is Open worktree, which only navigates. A PR from a fork reads "From a fork" and cannot be chosen. When the project's Walkthrough mode is Automatic, the dialog says a Walkthrough starts once the worktree is ready, and creating the worktree starts one against the PR's target.

## How to get to it

Sidebar → project row → Project actions → Review a pull request…. Cancel, Escape or the close button dismiss it. The item is hidden while the project is unavailable. The way back is the worktree row's Delete.

## Driving it with browser

Start with `start --browser-fixture --coding-tool`. In the fixture's project home, create a bare `remote.git`, push `main` to it, and from a clone push `feat/awv-spanish` (two commits), `feat/awv-spanish-1-2-language-and-catalog` (one more commit) and `fork-branch`. Add `origin` = `git@github.com:FabioFiorita/porcelain.git` to the fixture repository. In the manifest's `bin`, add a fake `ssh` that runs `git upload-pack <remote.git>` with inherited stdio, and a fake `gh` that answers `auth status` with `["fixture"]`, `repos/FabioFiorita/porcelain` with `{}`, the `PullRequestList` query with PR 7011 (head `feat/awv-spanish-1-2-language-and-catalog`, base `feat/awv-spanish`, `isCrossRepository: false`) and PR 7012 (`fork-branch` → `main`, `isCrossRepository: true`), and `PullRequestRead` with the PR whose `number=` matches.

1. Open the menu: "Review a pull request…" is first. Open it: two options, #7012 disabled with "From a fork".
2. Choose #7011 and press Create worktree: the dialog closes, the sidebar gains the PR row with #7011, and the review reads "It reads 1 commit and 1 changed file since origin/feat/awv-spanish." `git worktree list` shows `repository-worktrees/feat-awv-spanish-1-2-language-and-catalog`.
3. Reopen the dialog: nothing is preselected, #7011 reads "Checked out", and Open worktree sends no POST.
4. Remove the worktree and its branch with Git, set the project's Walkthrough mode to Automatic, and create it again: the dialog shows the automatic note, and after the POST to `.../pull-requests/7011/worktree` the client posts `{"base":"refs/remotes/origin/feat/awv-spanish","pullRequestNumber":7011}` to the new worktree's walkthrough.
5. Repeat step 1 at 414 × 896: the dialog fits, and both branch lines and the buttons are reachable.
