---
route: /
selectors:
  - 'Toggle Sidebar'
  - 'repository'
  - 'Rename project'
  - 'Name'
  - 'Rename'
tests:
  - apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts
  - apps/web/spec/integration/projects-rename.test.tsx
api:
  - PATCH /api/projects/:projectId
---
