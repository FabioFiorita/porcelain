---
route: /
selectors:
  - 'Files'
  - 'Open documents'
  - 'Code content'
  - 'Open diff'
  - 'Reviewed'
tests:
  - apps/web/spec/integration/files-return.test.tsx
  - apps/web/spec/integration/reviews-document-navigation.test.tsx
  - apps/web/spec/integration/pierre-workers.test.tsx
  - apps/web/spec/e2e/access-app-update.desktop.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/text
---
