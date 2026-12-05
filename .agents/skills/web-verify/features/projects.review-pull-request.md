---
route: /
selectors:
  - 'Project actions: '
  - 'Review a pull request…'
  - 'Review a pull request'
  - 'Find a pull request'
  - 'Open pull requests'
  - 'Create worktree'
  - 'Open worktree'
tests:
  - apps/server/spec/integration/projects-pull-request-worktree.integration.ts
  - packages/git/src/actions/commands/add-pull-request-worktree.spec.ts
  - packages/projects/src/services/open-pull-request-worktree-service.spec.ts
  - packages/client/src/features/projects/rules/pull-request.spec.ts
api:
  - GET /api/projects/:projectId/pull-requests
  - POST /api/projects/:projectId/pull-requests/:number/worktree
  - POST /api/worktrees/:worktreeId/walkthrough
---
