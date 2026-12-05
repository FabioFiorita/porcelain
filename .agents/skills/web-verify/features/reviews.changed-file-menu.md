---
route: /$projectId/$worktreeId
selectors:
  - 'Review'
  - 'Changes'
  - 'Mark as reviewed'
  - 'Unmark as reviewed'
  - 'Show timeline'
  - 'Timeline of '
  - ' as unreviewed'
tests:
  - apps/web/spec/integration/reviews-changed-file-menu.test.tsx
api:
  - DELETE /api/worktrees/:worktreeId/reviewed
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
  - GET /api/worktrees/:worktreeId/file-commits
  - GET /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
