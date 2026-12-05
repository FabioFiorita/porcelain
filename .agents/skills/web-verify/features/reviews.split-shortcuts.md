---
route: /
selectors:
  - 'Side panel'
  - 'Review'
  - 'Files'
  - 'Open file'
  - 'Open to the side'
  - 'Open documents'
  - 'Open documents, '
  - ' pane'
  - 'Close tab'
  - 'Open the tab to the side'
  - 'Git controls'
tests:
  - apps/web/spec/integration/reviews-split-shortcuts.test.tsx
  - apps/web/spec/integration/reviews-document-navigation.test.tsx
  - apps/web/spec/integration/files-editor-reopen.test.tsx
api:
  - GET /api/worktrees/:worktreeId/directory
  - GET /api/worktrees/:worktreeId/text
---
