---
route: /
selectors:
  - 'Commit'
  - 'Git controls'
  - 'Commit changes'
  - 'Message'
  - 'Commit selected files'
  - 'succeeded'
tests:
  - apps/web/spec/integration/git-actions-commit-draft.test.tsx
api:
  - POST /api/worktrees/:worktreeId/git/actions
---
