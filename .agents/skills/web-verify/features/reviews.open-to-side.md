---
route: /
selectors:
  - 'Review'
  - 'Worktree review'
  - 'Files'
  - 'Changes'
  - 'History'
  - 'Pinned files'
  - 'Pin file'
  - 'Open to the side'
  - 'Open in the right pane'
  - 'Open in the left pane'
  - 'Open graph'
  - 'Show timeline'
tests:
  - apps/web/spec/integration/reviews-open-to-side.test.tsx
  - apps/web/spec/integration/reviews-split-shortcuts.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - GET /api/worktrees/:worktreeId/text
  - GET /api/worktrees/:worktreeId/commits
  - GET /api/worktrees/:worktreeId/commits/:oid/files
  - POST /api/worktrees/:worktreeId/commits/:oid/diffs
  - POST /api/worktrees/:worktreeId/changes/diffs
  - GET /api/projects/:projectId/file-preferences
  - PUT /api/projects/:projectId/file-preferences
---
