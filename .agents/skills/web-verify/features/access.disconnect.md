---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Edit'
  - 'Not saving: changed on disk'
  - 'Toggle Sidebar'
  - 'Settings'
  - 'Computers'
  - 'Open This computer:'
  - 'Disconnect this browser'
  - 'Save or discard unsaved file drafts before disconnecting.'
  - 'Close'
  - 'Resume edit'
  - 'Reload'
  - 'This browser is not paired'
tests:
  - apps/web/spec/e2e/access-disconnect.e2e.ts
api:
  - DELETE /api/session
  - GET /api/session
  - GET /api/inventory
---
