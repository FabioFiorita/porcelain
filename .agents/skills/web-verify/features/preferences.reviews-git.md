---
route: /settings/$section
selectors:
  - 'Changes & Git'
  - 'Use these settings for'
  - 'Computer'
  - 'Spec files'
  - 'Pull strategy'
  - 'When archiving'
  - 'Read settings again'
  - 'to sync settings'
  - 'GitHub accounts'
  - 'GitHub account for'
  - 'Use the detected account for'
tests:
  - apps/web/spec/integration/settings-preferences.test.tsx
  - apps/web/spec/e2e/reviews-spec-files.e2e.ts
  - apps/server/spec/integration/access-review-git-settings.integration.ts
  - packages/client/src/features/preferences/rules/review-git-settings.spec.ts
  - packages/client/src/features/preferences/queries/review-git-settings.spec.ts
  - packages/client/src/features/projects/queries/worktree-navigator.spec.ts
api:
  - GET /api/review-git-settings
  - PATCH /api/review-git-settings
  - GET /api/projects/:projectId/github-account
  - PUT /api/projects/:projectId/github-account
---
