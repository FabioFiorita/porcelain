---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Preview'
  - 'Source'
  - 'HTML preview'
  - 'Not loaded: '
tests:
  - apps/web/spec/integration/files-html-preview.test.tsx
  - apps/web/spec/e2e/files-html-preview.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/preview-assets
  - GET /api/worktrees/:worktreeId/preview-file
---
