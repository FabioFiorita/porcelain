---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Branch'
  - 'Mark reviewed'
  - 'Mark '
  - ' as reviewed'
  - 'Unmark '
  - ' as unreviewed'
  - 'Mark as reviewed'
tests:
  - apps/web/spec/integration/changes-branch-marks.test.tsx
api:
  - GET /api/worktrees/:worktreeId/branch-bases
  - GET /api/worktrees/:worktreeId/branch-changes
  - GET /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
