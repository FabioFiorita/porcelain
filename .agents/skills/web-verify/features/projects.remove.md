---
route: /
selectors:
  - 'Toggle Sidebar'
  - 'repository'
  - 'Remove from Porcelain'
  - 'Cancel'
  - 'No projects yet'
  - 'Worktree not found'
tests:
  - apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts
  - apps/web/spec/e2e/projects-remove.e2e.ts
  - apps/web/spec/e2e/projects-retry.e2e.ts
  - apps/web/spec/integration/projects-remove.test.tsx
api:
  - POST /api/inventory/refresh
  - DELETE /api/projects/:projectId
---
