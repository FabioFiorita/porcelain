---
route: /
shell: desktop
selectors:
  - 'Toggle Sidebar'
  - 'Projects and worktrees'
  - 'Settings'
  - 'This computer'
  - 'Rename'
  - 'Name of this computer'
  - 'Save'
  - 'Icon: '
  - 'Laptop'
  - 'Desktop'
  - 'Open This computer:'
  - 'Close'
tests:
  - apps/web/spec/e2e/access-environment-name.desktop.e2e.ts
api:
  - GET /api/inventory
  - PUT /api/environment/name
  - PUT /api/environment/icon
---
