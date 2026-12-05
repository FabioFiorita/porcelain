---
route: /
selectors:
  - 'Review content'
  - 'as reviewed'
  - 'as unreviewed'
  - 'Unmark '
  - 'Toggle reviewed'
tests:
  - apps/web/spec/integration/reviews-mark-file.test.tsx
api:
  - DELETE /api/worktrees/:worktreeId/reviewed
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
  - GET /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
