---
route: /
selectors:
  - 'Review'
  - 'Branch'
  - 'Uncommitted'
  - ' · on the branch'
  - 'Reviewed'
  - 'Document controls'
tests:
  - apps/web/spec/integration/changes-review-branch.test.tsx
  - apps/web/spec/integration/changes-presentation.test.tsx
  - apps/web/spec/integration/changes-branch-marks.test.tsx
api:
  - DELETE /api/worktrees/:worktreeId/reviewed
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
  - GET /api/worktrees/:worktreeId/branch-bases
  - GET /api/worktrees/:worktreeId/branch-changes
  - GET /api/worktrees/:worktreeId/reviewed
  - POST /api/worktrees/:worktreeId/branch-changes/diffs
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
