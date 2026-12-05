---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Pin file'
  - 'Unpin file'
  - 'Unpin'
  - 'Pinned files'
tests:
  - apps/web/spec/integration/files-pin.test.tsx
api:
  - GET /api/projects/:projectId/file-preferences
  - PUT /api/projects/:projectId/file-preferences
---
