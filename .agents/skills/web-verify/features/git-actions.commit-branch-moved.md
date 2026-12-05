---
route: /
selectors:
  - 'Commit'
  - 'Commit changes'
  - 'Message'
  - 'Commit selected files'
  - 'Look again'
tests:
  - apps/web/spec/integration/git-actions-commit-branch-moved.test.tsx
api:
  - POST /api/worktrees/:worktreeId/git/actions
---
