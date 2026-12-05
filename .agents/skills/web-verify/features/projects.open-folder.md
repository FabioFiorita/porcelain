---
route: /
selectors:
  - 'Toggle Sidebar'
  - 'Open project'
  - 'Browse for a folder'
  - 'Folder path'
  - 'No subfolders.'
  - 'Pick a folder that is a Git repository.'
  - 'Up'
  - 'Every worktree appears in the sidebar.'
  - 'Reconnect'
  - 'Choose folder'
tests:
  - apps/web/spec/e2e/projects-reconnect.desktop.e2e.ts
  - apps/web/spec/e2e/projects-open-folder.e2e.ts
  - apps/web/spec/integration/projects-open-folder.test.tsx
  - apps/server/spec/projects-reconnection-retention.spec.ts
api:
  - GET /api/projects/folders
  - POST /api/projects
---
