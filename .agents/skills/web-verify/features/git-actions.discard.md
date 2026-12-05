---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Discard changes to'
  - 'Discard'
  - 'Cancel'
  - 'Discarded'
  - 'Restore'
  - 'Restored'
  - 'This change is no longer present.'
  - 'Look again'
  - 'Look at the diff again before discarding'
tests:
  - apps/web/spec/integration/git-actions-discarded-menu.test.tsx
  - apps/web/spec/integration/git-actions-discard.test.tsx
api:
  - POST /api/worktrees/:worktreeId/git/actions
---
