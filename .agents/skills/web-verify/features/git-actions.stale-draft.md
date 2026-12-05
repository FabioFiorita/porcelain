---
route: /
selectors:
  - 'Commit'
  - 'Commit changes'
  - 'Generate with AI'
  - 'Message'
  - 'Commit selected files'
  - 'Look again'
  - 'Amend last'
  - 'Amend last commit'
  - 'Single commit'
  - 'succeeded'
  - 'The worktree changed since this draft was proposed'
  - 'Use groups'
  - 'Message for commit'
  - 'Commit groups in order'
  - ' · committed'
tests:
  - apps/web/spec/integration/git-actions-stale-draft.test.tsx
api:
  - GET /api/git/commit-models
  - POST /api/worktrees/:worktreeId/git/actions
  - POST /api/worktrees/:worktreeId/git/commit-draft
---
