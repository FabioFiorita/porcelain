---
route: /settings/$section
shell: desktop
selectors:
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Ways in'
  - 'Local network'
  - 'Open This computer:'
  - 'Paired devices and links'
  - 'can update Porcelain'
  - 'can edit ways in'
  - 'Device name'
  - 'The paired device can update Porcelain'
  - 'Create pairing link'
  - 'Pairing link'
  - 'Pending link'
  - 'This device'
tests:
  - apps/web/spec/e2e/access-device-trust.desktop.e2e.ts
  - apps/web/spec/e2e/access-ways-in-permission.desktop.e2e.ts
api:
  - GET /api/access
  - POST /api/access/revoke
  - POST /api/access/trust
  - POST /api/access/ways-in-permission
  - POST /api/pairings
---
