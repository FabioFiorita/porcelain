---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review sidebar'
  - 'Hide side panel'
  - 'Show side panel'
  - 'Uncommitted changes'
  - 'Open graph'
  - 'Worktree review'
tests:
  - apps/web/spec/integration/reviews-side-panel.test.tsx
  - apps/web/spec/integration/history-list.test.tsx
  - apps/web/spec/e2e/projects-pr-state.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/changes
  - GET /api/worktrees/:worktreeId/commits
---
