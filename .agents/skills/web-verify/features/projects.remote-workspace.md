---
route: /remotes/$environmentId/$projectId/$worktreeId
shell: desktop
selectors:
  - 'Side panel'
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Computers'
  - 'Pairing link'
  - 'Add'
  - 'Close'
  - 'Online'
  - 'Reconnecting'
  - 'Done'
  - 'Git actions'
  - 'Create file or folder'
  - 'This computer'
  - 'Main worktree'
  - 'Computer:'
  - 'Mark '
  - 'Unmark '
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Source'
  - 'Walkthrough'
tests:
  - packages/client/src/features/live/commands/live-queries.spec.ts
  - apps/web/spec/integration/access-remote-access.test.tsx
  - apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts
api:
  - DELETE /api/worktrees/:worktreeId/reviewed
  - DELETE /api/worktrees/:worktreeId/reviewed-bulk
  - GET /api/environment
  - GET /api/inventory
  - GET /api/live
  - GET /api/worktrees/:worktreeId/directory
  - GET /api/worktrees/:worktreeId/reviewed
  - GET /api/worktrees/:worktreeId/text
  - POST /api/live/tickets
  - POST /api/pair
  - PUT /api/worktrees/:worktreeId/reviewed
  - PUT /api/worktrees/:worktreeId/reviewed-bulk
---
