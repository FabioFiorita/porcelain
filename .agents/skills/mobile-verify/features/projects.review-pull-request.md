---
screen: /review-pull-request
selectors:
  - 'Review a pull request'
  - 'Pull requests'
  - 'Find a pull request'
  - 'Create worktree'
  - 'Open worktree'
  - 'No open pull requests'
  - 'Project unavailable'
tests:
  - apps/server/spec/integration/projects-pull-request-worktree.integration.ts
  - packages/client/src/features/projects/rules/pull-request.spec.ts
api:
  - GET /api/projects/:projectId/pull-requests
  - POST /api/projects/:projectId/pull-requests/:number/worktree
  - POST /api/worktrees/:worktreeId/walkthrough
  - GET /api/inventory
---

# projects.review-pull-request

Review a pull request is a form sheet route opened from the Pull requests row at the end of a project's worktrees, which shows how many are open, or from a project header's ellipsis in Worktrees, the phone's counterpart of the web dialog ([web map](../../web-verify/features/projects.review-pull-request.md)). It lists the project's open pull requests as rows of `#n title` over `head → base`. Choosing one and pressing Create worktree fetches the branch and its target from `origin`, checks it out at `<repository>-worktrees/<branch with / as ->`, selects the new worktree and closes the sheet; its Changes tab on Branch compares against the pull request's target. A row that already has a checkout adds "· Checked out" and its button is Open worktree, which only selects it. A fork's row adds "· From a fork" and is disabled. Under the branches a row reads Draft, Checks failed and Conflicts, each only when GitHub says so. When the project writes Walkthroughs automatically, a note says one starts once the worktree is ready, and creating it starts one against the target.

## How to get to it (user POV)

- Worktree drawer → Pull requests under a project's worktrees; absent with no open pull requests, while searching and while the project is unavailable.
- Worktree drawer → project header ellipsis → Review a pull request (first item). Close or swipe-down dismisses it. The way back is the new worktree's Delete in [worktree actions](projects.worktree-actions.md).

## Driving it with agent-device

Preconditions: [surface baseline](README.md). Prepare the repository's `origin`, a fake `ssh` and a fake `gh` in the server instance's `bin` as the [web map](../../web-verify/features/projects.review-pull-request.md) describes, with PR 7011 (same repository) and PR 7012 (fork).

1. Open the sheet: #7011 and #7012 are listed, #7012 reads "From a fork" and cannot be chosen; Find a pull request filters by number, title or branch.
2. Choose #7011 and press Create worktree. The sheet closes, the new worktree is selected, and Changes → Branch reads `Branch · origin/feat/awv-spanish` and "compared with origin/feat/awv-spanish". `git worktree list` shows the new folder.
3. Reopen the sheet: #7011 reads "Checked out" and its button is Open worktree.

## Gotchas

- A project removed elsewhere shows Project unavailable. A GitHub failure shows its reason with Try again.
