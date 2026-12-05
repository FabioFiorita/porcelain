---
route: /
selectors:
  - 'Commit'
  - 'Message'
  - 'Commit selected files'
  - 'Committing…'
  - 'Git actions'
  - 'Stash changes'
  - 'Pop stash'
  - 'Working…'
  - 'Check outcome'
tests:
  - apps/web/spec/integration/git-actions-follow-receipt.test.tsx
  - apps/web/spec/integration/git-actions-recover-groups.test.tsx
  - apps/web/spec/integration/git-actions-push.test.tsx
api:
  - GET /api/worktrees/:worktreeId/git/receipts/:requestId
  - POST /api/worktrees/:worktreeId/git/actions
---
