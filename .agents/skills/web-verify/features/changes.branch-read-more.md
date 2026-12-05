---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Branch'
  - 'All branch changes'
  - 'Open document list'
  - 'Read '
  - ' more of '
  - 'Some patches could not be read.'
tests:
  - apps/web/spec/integration/changes-branch-read-more.test.tsx
api:
  - GET /api/worktrees/:worktreeId/branch-bases
  - GET /api/worktrees/:worktreeId/branch-changes
  - POST /api/worktrees/:worktreeId/branch-changes/diffs
---
