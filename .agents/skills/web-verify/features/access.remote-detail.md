---
route: /settings/$section/$environmentId
selectors:
  - 'Computers'
  - 'Computers list'
  - 'Open This computer:'
  - 'Computer settings'
  - 'Overview'
  - 'Address'
  - 'Computer ID'
  - 'Connection history'
  - 'Export history'
  - 'Ways in'
  - 'Saved connections'
  - 'Forget on this app'
  - 'Close'
tests:
  - apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts
api:
  - GET /api/environment
  - GET /api/session
  - POST /api/pair
  - GET /api/remote-access
  - PATCH /api/remote-access
---
