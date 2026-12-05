---
route: /
selectors:
  - 'Commit'
  - 'Commit changes'
  - 'Commit model'
  - 'Generate with AI'
  - 'Message'
  - 'Commit selected files'
  - 'succeeded'
  - 'Use groups'
  - 'Proposing commits'
  - 'Message for commit'
  - 'Commit groups in order'
  - ' · committed'
  - 'Look again'
  - 'Edit'
  - 'Excluded'
tests:
  - apps/web/spec/integration/git-actions-draft-commit.test.tsx
api:
  - GET /api/git/commit-models
  - POST /api/worktrees/:worktreeId/git/actions
  - POST /api/worktrees/:worktreeId/git/commit-draft
---
