---
route: /settings/$section
shell: desktop
selectors:
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Open This computer:'
  - 'Ways in'
  - 'Local network'
  - 'Device name'
  - 'Create pairing link'
  - 'Pairing QR code'
  - 'Pairing link'
  - 'Copy link'
  - 'Paired devices and links'
  - 'This device'
  - 'Pending link'
  - 'Cancel the link for'
  - 'Revoke'
tests:
  - apps/web/spec/e2e/access-share.desktop.e2e.ts
api:
  - GET /api/access
  - GET /api/inventory
  - GET /api/remote-access
  - PATCH /api/remote-access
  - POST /api/access/revoke
  - POST /api/pairings
---
