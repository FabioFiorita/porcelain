---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Rename'
  - 'Invalid name'
  - 'This change is no longer present.'
tests:
  - apps/web/spec/integration/files-rename.test.tsx
  - apps/web/spec/e2e/files-search.desktop.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/directory
  - POST /api/worktrees/:worktreeId/files
---
