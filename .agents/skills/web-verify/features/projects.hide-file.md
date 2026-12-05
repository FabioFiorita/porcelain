---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Hide file'
  - 'Show file'
  - ' hidden '
  - 'Show'
  - 'Hide'
tests:
  - apps/web/spec/integration/projects-hide-file.test.tsx
api:
  - GET /api/projects/:projectId/file-preferences
  - PUT /api/projects/:projectId/file-preferences
---
