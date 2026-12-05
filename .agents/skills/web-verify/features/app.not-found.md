---
route: /$
selectors:
  - 'Page not found'
  - 'Worktree not found'
  - 'Open available worktree'
  - 'Back to workspace'
  - 'Toggle Sidebar'
  - 'Projects and worktrees'
  - 'Settings'
tests:
  - apps/web/spec/e2e/app-routing.e2e.ts
api:
  - GET /api/inventory
---
