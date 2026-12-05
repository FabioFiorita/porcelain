---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Start of history.'
  - 'Worktree review'
tests:
  - apps/web/spec/integration/history-browse.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
---
