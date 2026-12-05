---
route: /
selectors:
  - 'Open on GitHub'
  - 'Archive'
  - 'Archive pull request?'
  - 'Merge'
  - 'Merge pull request #'
  - 'What blocks the merge'
  - 'Re-run failed jobs'
  - 'Re-run this job'
  - 'Comment on GitHub'
  - 'Back to the worktree'
tests:
  - apps/desktop/spec/e2e/images.e2e.ts
  - apps/web/spec/e2e/projects-pr-state.e2e.ts
  - apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts
  - apps/web/spec/e2e/review-archive.e2e.ts
api:
  - GET /api/projects/:projectId/pull-requests/:number
  - POST /api/projects/:projectId/pull-requests/:number/archive
  - POST /api/projects/:projectId/pull-requests/:number/merge
  - GET /api/projects/:projectId/pull-requests/:number/status
  - GET /api/projects/:projectId/pull-requests/:number/jobs/:jobId/log
  - POST /api/projects/:projectId/pull-requests/:number/rerun
  - POST /api/projects/:projectId/pull-requests/:number/comments
---
