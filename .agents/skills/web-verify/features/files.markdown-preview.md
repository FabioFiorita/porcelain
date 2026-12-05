---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Reader'
  - 'Source'
  - 'This file is too large to display as text.'
tests:
  - apps/web/spec/integration/files-markdown-preview.test.tsx
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/preview-assets
  - GET /api/worktrees/:worktreeId/preview-file
---
