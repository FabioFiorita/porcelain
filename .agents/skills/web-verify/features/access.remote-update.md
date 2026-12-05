---
route: /settings/$section
selectors:
  - 'Computers'
  - 'Update'
  - 'Needs trust'
  - 'Copy device ID'
  - 'Updates available'
  - 'Manage computers'
tests:
  - apps/web/spec/e2e/access-service-ahead.e2e.ts
  - apps/web/spec/e2e/access-remote-update.desktop.e2e.ts
  - apps/web/spec/e2e/access-app-update.desktop.e2e.ts
api:
  - GET /api/service/update
  - POST /api/service/update
---
