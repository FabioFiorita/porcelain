---
route: /
selectors:
  - 'Review'
  - 'No walkthrough yet.'
  - 'Write walkthrough'
  - 'No writers available'
  - 'Check again'
  - 'Project walkthrough settings'
  - 'Writing the walkthrough'
  - 'How the system grew'
  - 'Other changed files'
  - 'Comment on this step, or ask the agent'
  - 'Mark decided'
  - 'Update walkthrough'
  - 'Try again'
  - 'Writing the walkthrough'
  - 'By step'
  - 'Your call'
  - 'Go to lines'
  - 'Previous step'
  - 'Next step'
  - 'Copy step'
  - 'Open file'
  - 'Open step code'
  - 'Enlarge before screenshot'
  - 'Enlarge after screenshot'
  - 'More checks on the pull request'
tests:
  - apps/web/spec/integration/walkthroughs-page.test.tsx
  - apps/web/spec/integration/walkthrough-blocks.test.tsx
  - apps/web/spec/integration/walkthrough-writer-availability.test.tsx
  - apps/web/spec/integration/walkthrough-conversations.test.tsx
  - apps/server/spec/integration/walkthroughs-fake-writer.integration.ts
api:
  - GET /api/worktrees/:worktreeId/walkthrough
  - POST /api/worktrees/:worktreeId/walkthrough
  - GET /api/worktrees/:worktreeId/walkthrough/:runId/assets/:assetId
  - GET /api/worktrees/:worktreeId/branch-changes
---
