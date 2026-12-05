---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'All changes'
  - 'The changes in this document could not be read.'
  - 'Try again'
tests:
  - apps/web/spec/integration/changes-diff-recovery.test.tsx
api:
  - GET /api/worktrees/:worktreeId/changes
  - POST /api/worktrees/:worktreeId/changes/diffs
---
