---
route: /
selectors:
  - 'Toggle Sidebar'
  - 'repository'
  - 'Remove from Porcelain'
  - 'No projects yet'
  - 'Worktree not found'
  - 'Open project'
  - 'Folder path'
  - 'Every worktree appears in the sidebar.'
  - 'Main worktree'
tests:
  - apps/web/spec/e2e/projects-open-linked-worktree.e2e.ts
api:
  - DELETE /api/projects/:projectId
  - POST /api/projects
---
