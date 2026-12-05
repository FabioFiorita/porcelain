---
route: /
selectors:
  - 'All files'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Create file or folder'
  - 'New file'
  - 'New folder'
  - 'Rename'
tests:
  - apps/web/spec/integration/files-create.test.tsx
  - apps/web/spec/integration/files-context-menu.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - POST /api/worktrees/:worktreeId/files
---
