---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Find in file'
  - 'Previous match'
  - 'Next match'
  - 'Close find'
  - 'Edit'
  - 'Search'
tests:
  - apps/web/spec/integration/files-find.test.tsx
api:
  - GET /api/worktrees/:worktreeId/text
---
