---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Duplicate'
tests:
  - apps/web/spec/integration/files-duplicate.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - POST /api/worktrees/:worktreeId/files
---
