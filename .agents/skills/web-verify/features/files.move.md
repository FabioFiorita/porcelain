---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'This change is no longer present.'
tests:
  - apps/web/spec/integration/files-move.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - POST /api/worktrees/:worktreeId/files
---
