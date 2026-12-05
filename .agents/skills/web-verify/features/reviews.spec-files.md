---
route: /
selectors:
  - 'Review'
  - 'Changes'
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Spec files'
  - 'Use these settings for'
  - 'Close'
tests:
  - apps/web/spec/e2e/reviews-spec-files.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/changes
  - PATCH /api/review-git-settings
---
