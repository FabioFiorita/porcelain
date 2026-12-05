---
route: /settings/$section
selectors:
  - 'Settings'
  - 'Computers'
  - 'Pairing link'
  - 'Add'
  - 'Computers list'
  - 'Forget on this app'
tests:
  - apps/web/spec/e2e/access-remote-computers.desktop.e2e.ts
  - apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts
api:
  - POST /api/pair
  - GET /api/environment
  - GET /api/session
---
