---
route: /settings/$section
selectors:
  - 'Computers'
  - 'Open This computer:'
  - 'Update'
  - 'Up to date'
  - 'Reload'
  - 'Could not check for updates'
  - 'Try again'
tests:
  - apps/web/spec/integration/access-service-update.test.tsx
  - packages/client/src/features/access/queries/settings-update-matrix.spec.ts
api:
  - GET /api/service/update
  - POST /api/service/update
---
