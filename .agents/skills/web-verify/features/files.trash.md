---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Move to trash'
  - 'Cancel'
tests:
  - apps/web/spec/integration/files-trash.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - POST /api/worktrees/:worktreeId/files
---
