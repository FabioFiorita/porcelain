---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Copy commit id'
  - 'Copy message'
  - 'Copy hash'
tests:
  - apps/web/spec/integration/history-copy-commit.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
  - GET /api/worktrees/:worktreeId/commits/:oid/files
---
