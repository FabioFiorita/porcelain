---
route: /
selectors:
  - 'Git actions'
  - 'Stash changes'
  - 'Message'
  - 'Pop stash'
  - 'Stash'
  - 'Include untracked files'
tests:
  - apps/web/spec/integration/git-actions-stash.test.tsx
api:
  - GET /api/worktrees/:worktreeId/git/status
  - POST /api/worktrees/:worktreeId/git/actions
---
