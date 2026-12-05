---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Source'
  - 'Changes'
tests:
  - apps/web/spec/integration/changes-live-update.test.tsx
  - apps/web/spec/integration/files-disk-refresh.test.tsx
  - apps/web/spec/integration/changes-return.test.tsx
api:
  - GET /api/live
  - GET /api/worktrees/:worktreeId/changes
  - GET /api/worktrees/:worktreeId/directory
  - GET /api/worktrees/:worktreeId/text
---
