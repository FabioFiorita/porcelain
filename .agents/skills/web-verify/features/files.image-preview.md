---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'This file is binary or uses an unsupported text encoding.'
  - 'Timeline'
  - 'Copy path'
tests:
  - apps/web/spec/integration/files-image-preview.test.tsx
api:
  - GET /api/worktrees/:worktreeId/asset
  - GET /api/worktrees/:worktreeId/text
---
