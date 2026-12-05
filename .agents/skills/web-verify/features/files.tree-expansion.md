---
route: /
selectors:
  - 'Review'
  - 'Files'
  - 'All files'
  - 'Search files'
  - 'No files match your search.'
  - 'more not shown; search to find them.'
tests:
  - packages/client/src/features/files/rules/file-icons.spec.ts
  - apps/web/spec/integration/files-tree-expansion.test.tsx
  - packages/client/src/features/files/rules/file-tree.spec.ts
  - apps/web/spec/e2e/files-search.desktop.e2e.ts
api:
  - GET /api/worktrees/:worktreeId/directory
  - GET /api/worktrees/:worktreeId/paths
---
