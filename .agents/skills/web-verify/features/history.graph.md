---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Open graph'
  - 'Commit graph'
  - 'Merge commit'
  - 'history-graph'
tests:
  - apps/web/spec/e2e/history-graph.e2e.ts
  - apps/web/spec/integration/history-return.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
  - GET /api/worktrees/:worktreeId/commits/:oid/files
---
