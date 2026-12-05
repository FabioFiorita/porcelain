---
route: /
selectors:
  - 'Toggle Sidebar'
  - 'Open project'
  - 'Browse for a folder'
  - 'Folder path'
  - 'Every worktree appears in the sidebar.'
tests:
  - apps/web/spec/integration/projects-open-folder.test.tsx
api:
  - GET /api/projects/folders
  - POST /api/projects
---
