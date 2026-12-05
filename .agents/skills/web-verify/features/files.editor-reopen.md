---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Edit'
  - 'Done'
  - 'Saves as you pause'
  - 'Open to the side'
tests:
  - apps/web/spec/integration/files-editor-reopen.test.tsx
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/files
---
