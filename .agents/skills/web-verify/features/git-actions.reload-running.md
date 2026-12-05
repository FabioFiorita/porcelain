---
route: /
selectors:
  - 'Commit'
  - 'Message'
  - 'Commit selected files'
  - 'Committing…'
  - 'Outcome not yet confirmed'
  - 'A Git action was interrupted:'
tests:
  - apps/web/spec/e2e/git-actions-reload-running.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/git/receipts/:requestId
  - POST /api/worktrees/:worktreeId/git/actions
---
