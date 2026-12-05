---
route: /
selectors:
  - 'Git actions'
  - 'Push'
  - 'Pull'
  - 'No upstream branch to pull from.'
tests:
  - apps/web/spec/integration/git-actions-push.test.tsx
api:
  - GET /api/worktrees/:worktreeId/git/status
  - POST /api/worktrees/:worktreeId/git/actions
---
