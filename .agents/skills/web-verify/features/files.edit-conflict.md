---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Edit'
  - 'Done'
  - 'Not saving: changed on disk'
  - 'Copy draft'
  - 'Reload'
tests:
  - apps/web/spec/integration/files-edit-conflict.test.tsx
api:
  - POST /api/worktrees/:worktreeId/files
---
