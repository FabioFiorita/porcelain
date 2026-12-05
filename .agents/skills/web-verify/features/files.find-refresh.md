---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Find in file'
tests:
  - apps/web/spec/integration/files-find-refresh.test.tsx
api:
  - GET /api/worktrees/:worktreeId/text
---
