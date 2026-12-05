---
route: /
selectors:
  - 'Search worktrees'
  - 'Projects and worktrees'
  - 'Filter worktrees'
  - 'Computer:'
  - 'Navigator controls'
  - 'Settings'
  - 'Keyboard shortcuts'
tests:
  - apps/web/spec/e2e/projects-search.e2e.ts
  - apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts
  - apps/web/spec/e2e/truncated-text.e2e.ts
  - apps/web/spec/e2e/projects-manage.e2e.ts
  - apps/web/spec/e2e/projects-retry.e2e.ts
  - packages/client/src/features/projects/queries/worktree-navigator.spec.ts
  - apps/web/spec/e2e/projects-recent-rows.e2e.ts
  - apps/web/spec/e2e/projects-label-containment.e2e.ts
  - apps/web/spec/e2e/review-archive.e2e.ts
  - apps/web/spec/e2e/projects-pr-state.e2e.ts
  - packages/client/src/features/projects/rules/worktree-actions.spec.ts
api:
  - GET /api/inventory
  - GET /api/worktrees/:worktreeId/git/status
  - GET /api/projects/:projectId/pull-requests/:number/checks
---
