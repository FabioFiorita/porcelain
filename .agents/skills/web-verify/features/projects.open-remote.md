---
route: /remotes/$environmentId/$projectId/$worktreeId
shell: desktop
selectors:
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Computers'
  - 'Pairing link'
  - 'Add'
  - 'Close'
  - 'Online'
  - 'Open project'
  - 'Open project on'
  - 'This computer'
  - 'Browse for a repository on '
  - 'Browse for a repository on the Porcelain server.'
  - 'Every worktree appears in the sidebar.'
tests:
  - apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts
api:
  - GET /api/environment
  - GET /api/inventory
  - GET /api/projects/folders
  - POST /api/pair
  - POST /api/projects
---
