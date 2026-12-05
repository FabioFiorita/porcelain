---
route: /settings/$section
shell: desktop
selectors:
  - 'Settings'
  - 'Settings sections'
  - 'General'
  - 'Changes & Git'
  - 'Computers'
  - 'Open This computer:'
  - 'Name of this computer'
  - 'Documents open as'
  - 'Close'
tests:
  - apps/web/spec/e2e/app-settings-page.desktop.e2e.ts
  - apps/web/spec/e2e/app-settings-history.e2e.ts
  - apps/web/spec/integration/settings-dialog.test.tsx
api:
  - PUT /api/projects/:projectId/walkthrough-settings
  - GET /api/inventory
---
