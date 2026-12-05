---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Branch'
  - 'Compare against '
  - 'Find a base branch'
tests:
  - apps/web/spec/e2e/changes-branch-base.e2e.ts
  - apps/web/spec/integration/changes-branch-base.test.tsx
  - apps/web/spec/integration/changes-return.test.tsx
api:
  - GET /api/worktrees/:worktreeId/branch-bases
  - GET /api/worktrees/:worktreeId/branch-changes
---
