---
route: /
selectors:
  - 'Mark all reviewed'
  - 'Unmark '
  - 'Marked '
  - 'Mark changed '
  - 'Changed since reviewed'
  - 'as reviewed'
  - 'as unreviewed'
tests:
  - apps/web/spec/integration/reviews-mark-all.test.tsx
api:
  - DELETE /api/worktrees/:worktreeId/reviewed
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
  - GET /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
