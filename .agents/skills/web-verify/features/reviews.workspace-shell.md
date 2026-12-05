---
route: /$projectId/$worktreeId
selectors:
  - 'Worktree navigator and document panes'
  - 'Open documents'
  - 'Open document list'
  - 'Compare'
  - 'Uncommitted'
  - 'Branch'
tests:
  - apps/web/spec/e2e/workspace-shell.e2e.ts
  - apps/web/spec/e2e/reviews-tab-keyboard.e2e.ts
api:
  - GET /api/inventory
  - GET /api/worktrees/:worktreeId/text
---
