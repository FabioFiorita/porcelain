---
route: /settings/$section
selectors:
  - 'Default walkthrough writer'
  - 'Walkthrough settings'
  - 'Project walkthrough settings'
  - 'Walkthrough writer'
  - 'Walkthrough effort'
  - 'Walkthrough mode'
  - 'No writers available'
  - 'Check again'
  - 'Save'
tests:
  - apps/server/spec/integration/walkthrough-settings.integration.ts
  - apps/server/spec/integration/walkthroughs-restart.integration.ts
  - packages/agents/src/walkthrough-writing/installed-walkthrough-model-reader.spec.ts
  - apps/web/spec/integration/projects-rename.test.tsx
  - packages/client/src/features/projects/rules/walkthrough-writer.spec.ts
  - apps/web/spec/integration/walkthrough-writer-availability.test.tsx
api:
  - GET /api/walkthrough-settings
  - PUT /api/walkthrough-settings
  - PUT /api/projects/:projectId/walkthrough-settings
  - GET /api/inventory
---
