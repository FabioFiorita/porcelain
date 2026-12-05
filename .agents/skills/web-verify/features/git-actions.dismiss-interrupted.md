---
route: /
selectors:
  - 'Commit'
  - 'Message'
  - 'Commit selected files'
  - 'A Git action was interrupted:'
  - 'Check the current changes before trying again.'
  - 'Got it'
tests:
  - apps/web/spec/integration/git-actions-dismiss-interrupted.test.tsx
api:
  - DELETE /api/worktrees/:worktreeId/git/interrupted/:requestId
  - POST /api/worktrees/:worktreeId/git/actions
---
