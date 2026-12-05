---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Edit'
  - 'Done'
  - 'Saved'
  - 'Saves as you pause'
  - 'Saving edits the changes you are reviewing.'
tests:
  - apps/web/spec/integration/files-edit.test.tsx
  - apps/web/spec/integration/pierre-editor-input.test.tsx
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/files
---
