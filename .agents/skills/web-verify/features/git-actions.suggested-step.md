---
route: /
selectors:
  - 'Commit'
  - 'Pull'
  - 'Apply stash'
  - 'Git actions'
  - 'Stash changes'
  - 'Git controls'
tests:
  - apps/web/spec/integration/git-actions-suggested-step.test.tsx
  - packages/client/src/features/preferences/rules/review-git-settings.spec.ts
api:
  - GET /api/worktrees/:worktreeId/git/status
  - POST /api/worktrees/:worktreeId/git/actions
---
