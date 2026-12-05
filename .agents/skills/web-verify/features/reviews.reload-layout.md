---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Pin'
  - 'Unpin '
  - 'Changes'
  - 'All changes'
  - 'Collapse'
  - 'Expand'
  - 'Close '
tests:
  - apps/web/spec/e2e/reviews-reload-layout.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/text
  - POST /api/worktrees/:worktreeId/changes/diffs
---
