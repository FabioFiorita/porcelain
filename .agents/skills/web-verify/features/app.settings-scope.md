---
route: /settings/$section
shell: desktop
selectors:
  - 'Settings'
  - 'Settings sections'
  - 'General'
  - 'Changes & Git'
  - 'Computers'
  - 'Documents open as'
  - 'Pair a device'
  - 'Open This computer:'
  - 'Ways in'
  - 'Local network'
tests:
  - apps/web/spec/e2e/app-settings-scope.desktop.e2e.ts
  - apps/web/spec/e2e/app-settings-documents.e2e.ts
  - apps/web/spec/e2e/app-settings-model.desktop.e2e.ts
api:
  - GET /api/remote-access
  - PATCH /api/remote-access
---
