---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'History'
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Close'
tests:
  - apps/web/spec/e2e/app-tab-title.e2e.ts
api:
  - GET /api/inventory
  - GET /api/worktrees/:worktreeId/commits
  - GET /api/worktrees/:worktreeId/text
---
