---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Changes without code preview'
  - 'Binary change'
  - 'Copy hash'
tests:
  - apps/web/spec/integration/history-open-commit.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
  - GET /api/worktrees/:worktreeId/commits/:oid/files
  - POST /api/worktrees/:worktreeId/commits/:oid/diffs
---
