---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'History'
  - 'Merge commit'
  - 'Commit graph'
  - 'Open graph'
  - 'Start of history.'
tests:
  - apps/web/spec/integration/history-list.test.tsx
  - apps/web/spec/integration/history-keyboard.test.tsx
  - apps/web/spec/integration/history-return.test.tsx
api:
  - GET /api/worktrees/:worktreeId/commits
---
