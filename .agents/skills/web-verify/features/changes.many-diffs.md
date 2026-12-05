---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'All changes'
  - 'The changes in this document could not be read.'
  - 'changes shown'
tests:
  - apps/web/spec/integration/changes-many-diffs.test.tsx
  - apps/web/spec/integration/changes-presentation.test.tsx
  - apps/web/spec/integration/workspace-read-failure.test.tsx
api:
  - GET /api/worktrees/:worktreeId/changes
  - POST /api/worktrees/:worktreeId/changes/diffs
---
