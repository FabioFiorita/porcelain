---
route: /
selectors:
  - 'Commit'
  - 'Commit changes'
  - 'No coding CLI available.'
  - 'Generate with AI'
  - 'Commit selected files'
  - 'Message'
  - 'succeeded'
tests:
  - apps/web/spec/integration/git-actions-commit-draft.test.tsx
api:
  - GET /api/git/commit-models
  - POST /api/worktrees/:worktreeId/git/actions
---
