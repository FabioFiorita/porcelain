---
route: /
selectors:
  - 'Projects and worktrees'
  - 'Copy worktree path'
  - 'Switch branch'
  - 'Find a branch'
  - 'Delete'
  - 'Delete local worktree'
  - 'Delete local branch'
  - 'Delete remote branch'
tests:
  - apps/web/spec/e2e/projects-worktree-actions.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/branch-bases
  - GET /api/review-git-settings
  - POST /api/worktrees/:worktreeId/git/actions
  - POST /api/worktrees/:worktreeId/delete
---
