---
route: /settings/$section
selectors:
  - 'Settings'
  - 'Settings sections'
  - 'General'
  - 'Changes & Git'
  - 'Computers'
  - 'Pair a device'
  - 'Open This computer:'
  - 'Connection history'
  - 'Export history'
  - 'Disconnect this browser'
tests:
  - apps/web/spec/e2e/app-settings-without-sharing.e2e.ts
api:
  - GET /api/access
  - GET /api/inventory
  - GET /api/remote-access
  - GET /api/service/update
---
