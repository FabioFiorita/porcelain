---
route: /$projectId/$worktreeId
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Could not display the workspace.'
  - 'This browser is not paired'
  - 'Review content'
tests:
  - apps/web/spec/e2e/access-restore-outage.e2e.ts
api:
  - GET /api/inventory
---
