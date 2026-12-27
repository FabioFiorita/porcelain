import type { FileRoutesByTo } from './src/routeTree.gen.ts';

type Endpoint = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /api/${string}`;
type Feature = {
  readonly shell?: 'desktop';
  readonly tests: readonly [string, ...string[]];
  readonly api: readonly Endpoint[];
};
type Page = { readonly [feature: string]: Feature };

export const features = {
  '/': {
    'access.disconnect': {
      tests: ['apps/web/spec/e2e/access-disconnect.e2e.ts'],
      api: ['DELETE /api/session', 'GET /api/session', 'GET /api/inventory'],
    },
    'access.environment-name': {
      shell: 'desktop',
      tests: ['apps/web/spec/e2e/access-environment-name.desktop.e2e.ts'],
      api: [
        'GET /api/inventory',
        'PUT /api/environment/name',
        'PUT /api/environment/icon',
      ],
    },
    'app.shell': {
      tests: [
        'apps/web/spec/e2e/app-routing.e2e.ts',
        'apps/web/spec/e2e/app-first-paint.e2e.ts',
      ],
      api: ['GET /api/inventory'],
    },
    'app.tab-title': {
      tests: ['apps/web/spec/e2e/app-tab-title.e2e.ts'],
      api: [
        'GET /api/inventory',
        'GET /api/worktrees/:worktreeId/commits',
        'GET /api/worktrees/:worktreeId/text',
      ],
    },
    'changes.branch-base': {
      tests: [
        'apps/web/spec/e2e/changes-branch-base.e2e.ts',
        'apps/web/spec/integration/changes-branch-base.test.tsx',
        'apps/web/spec/integration/changes-return.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/branch-bases',
        'GET /api/worktrees/:worktreeId/branch-changes',
      ],
    },
    'changes.branch-marks': {
      tests: ['apps/web/spec/integration/changes-branch-marks.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/branch-bases',
        'GET /api/worktrees/:worktreeId/branch-changes',
        'GET /api/worktrees/:worktreeId/reviewed',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'changes.branch-read-more': {
      tests: ['apps/web/spec/integration/changes-branch-read-more.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/branch-bases',
        'GET /api/worktrees/:worktreeId/branch-changes',
        'POST /api/worktrees/:worktreeId/branch-changes/diffs',
      ],
    },
    'changes.diff-recovery': {
      tests: ['apps/web/spec/integration/changes-diff-recovery.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/changes',
        'POST /api/worktrees/:worktreeId/changes/diffs',
      ],
    },
    'changes.whitespace': {
      tests: ['apps/web/spec/integration/changes-hide-whitespace.test.tsx'],
      api: ['POST /api/worktrees/:worktreeId/changes/diffs'],
    },
    'changes.image-versions': {
      tests: ['apps/web/spec/integration/changes-image-versions.test.tsx'],
      api: [
        'POST /api/worktrees/:worktreeId/changes/diffs',
        'GET /api/worktrees/:worktreeId/asset',
      ],
    },
    'changes.hidden-lines': {
      tests: ['apps/web/spec/integration/changes-open-hidden-lines.test.tsx'],
      api: [
        'POST /api/worktrees/:worktreeId/changes/diffs',
        'GET /api/worktrees/:worktreeId/file-version',
      ],
    },
    'changes.live-update': {
      tests: [
        'apps/web/spec/integration/changes-live-update.test.tsx',
        'apps/web/spec/integration/files-disk-refresh.test.tsx',
        'apps/web/spec/integration/changes-return.test.tsx',
      ],
      api: [
        'GET /api/live',
        'GET /api/worktrees/:worktreeId/changes',
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/text',
      ],
    },
    'changes.many-diffs': {
      tests: [
        'apps/web/spec/integration/changes-many-diffs.test.tsx',
        'apps/web/spec/integration/changes-presentation.test.tsx',
        'apps/web/spec/integration/workspace-read-failure.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/changes',
        'POST /api/worktrees/:worktreeId/changes/diffs',
      ],
    },
    'changes.merge-review': {
      tests: [
        'apps/web/spec/e2e/walkthroughs-overview.e2e.ts',
        'apps/server/spec/integration/walkthroughs-overview.integration.ts',
        'apps/web/src/features/workspace/rules/merge-review.spec.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/branch-changes',
        'GET /api/worktrees/:worktreeId/walkthrough-overview',
        'POST /api/worktrees/:worktreeId/walkthrough-overview/check',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'changes.organized-diff': {
      tests: [
        'apps/server/spec/integration/changes-organize-branch-diff.integration.ts',
        'apps/web/src/features/workspace/rules/organized-diff.spec.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/branch-changes',
        'POST /api/worktrees/:worktreeId/branch-changes/organize',
      ],
    },
    'changes.review-branch': {
      tests: [
        'apps/web/spec/integration/changes-review-branch.test.tsx',
        'apps/web/spec/integration/changes-presentation.test.tsx',
        'apps/web/spec/integration/changes-branch-marks.test.tsx',
      ],
      api: [
        'DELETE /api/worktrees/:worktreeId/reviewed-bulk',
        'GET /api/worktrees/:worktreeId/branch-bases',
        'GET /api/worktrees/:worktreeId/branch-changes',
        'GET /api/worktrees/:worktreeId/reviewed',
        'POST /api/worktrees/:worktreeId/branch-changes/diffs',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'files.create': {
      tests: [
        'apps/web/spec/integration/files-create.test.tsx',
        'apps/web/spec/integration/files-context-menu.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.duplicate': {
      tests: ['apps/web/spec/integration/files-duplicate.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.move': {
      tests: ['apps/web/spec/integration/files-move.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.pin': {
      tests: ['apps/web/spec/integration/files-pin.test.tsx'],
      api: [
        'GET /api/projects/:projectId/file-preferences',
        'PUT /api/projects/:projectId/file-preferences',
      ],
    },
    'files.quick-open': {
      tests: ['apps/web/spec/integration/files-quick-open.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/paths',
        'GET /api/worktrees/:worktreeId/text',
      ],
    },
    'files.rename': {
      tests: [
        'apps/web/spec/integration/files-rename.test.tsx',
        'apps/web/spec/e2e/files-search.desktop.e2e.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.return': {
      tests: [
        'apps/web/spec/integration/files-return.test.tsx',
        'apps/web/spec/integration/reviews-document-navigation.test.tsx',
        'apps/web/spec/integration/pierre-workers.test.tsx',
        'apps/web/spec/e2e/access-app-update.desktop.e2e.ts',
      ],
      api: ['GET /api/worktrees/:worktreeId/text'],
    },
    'files.text-search': {
      tests: ['apps/web/spec/integration/files-text-search.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/search',
        'GET /api/worktrees/:worktreeId/text',
      ],
    },
    'files.timeline': {
      tests: [
        'apps/web/spec/integration/files-timeline.test.tsx',
        'packages/client/src/features/history/queries/history.spec.ts',
        'packages/git/src/history/commands/list-file-commits.spec.ts',
        'apps/server/spec/integration/changes-list-file-commits.integration.ts',
        'apps/web/spec/integration/reviews-reopen-document.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/commits/:oid/files',
        'GET /api/worktrees/:worktreeId/file-commits',
        'POST /api/worktrees/:worktreeId/commits/:oid/diffs',
      ],
    },
    'files.trash': {
      tests: ['apps/web/spec/integration/files-trash.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.tree-expansion': {
      tests: [
        'packages/client/src/features/files/rules/file-icons.spec.ts',
        'apps/web/spec/integration/files-tree-expansion.test.tsx',
        'packages/client/src/features/files/rules/file-tree.spec.ts',
        'apps/web/spec/e2e/files-search.desktop.e2e.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/paths',
      ],
    },
    'git-actions.commit-branch-moved': {
      tests: [
        'apps/web/spec/integration/git-actions-commit-branch-moved.test.tsx',
      ],
      api: ['POST /api/worktrees/:worktreeId/git/actions'],
    },
    'git-actions.commit-draft': {
      tests: ['apps/web/spec/integration/git-actions-commit-draft.test.tsx'],
      api: [
        'GET /api/git/commit-models',
        'POST /api/worktrees/:worktreeId/git/actions',
      ],
    },
    'git-actions.commit': {
      tests: ['apps/web/spec/integration/git-actions-commit-draft.test.tsx'],
      api: ['POST /api/worktrees/:worktreeId/git/actions'],
    },
    'git-actions.discard': {
      tests: [
        'apps/web/spec/integration/git-actions-discarded-menu.test.tsx',
        'apps/web/spec/integration/git-actions-discard.test.tsx',
      ],
      api: ['POST /api/worktrees/:worktreeId/git/actions'],
    },
    'git-actions.draft-commit': {
      tests: ['apps/web/spec/integration/git-actions-draft-commit.test.tsx'],
      api: [
        'GET /api/git/commit-models',
        'POST /api/worktrees/:worktreeId/git/actions',
        'POST /api/worktrees/:worktreeId/git/commit-draft',
      ],
    },
    'git-actions.follow-receipt': {
      tests: [
        'apps/web/spec/integration/git-actions-follow-receipt.test.tsx',
        'apps/web/spec/integration/git-actions-recover-groups.test.tsx',
        'apps/web/spec/integration/git-actions-push.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/git/receipts/:requestId',
        'POST /api/worktrees/:worktreeId/git/actions',
      ],
    },
    'git-actions.push': {
      tests: ['apps/web/spec/integration/git-actions-push.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/git/status',
        'POST /api/worktrees/:worktreeId/git/actions',
      ],
    },
    'git-actions.stale-draft': {
      tests: ['apps/web/spec/integration/git-actions-stale-draft.test.tsx'],
      api: [
        'GET /api/git/commit-models',
        'POST /api/worktrees/:worktreeId/git/actions',
        'POST /api/worktrees/:worktreeId/git/commit-draft',
      ],
    },
    'git-actions.stash': {
      tests: ['apps/web/spec/integration/git-actions-stash.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/git/status',
        'POST /api/worktrees/:worktreeId/git/actions',
      ],
    },
    'git-actions.suggested-step': {
      tests: [
        'apps/web/spec/integration/git-actions-suggested-step.test.tsx',
        'packages/client/src/features/preferences/rules/review-git-settings.spec.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/git/status',
        'POST /api/worktrees/:worktreeId/git/actions',
      ],
    },
    'history.browse': {
      tests: ['apps/web/spec/integration/history-browse.test.tsx'],
      api: ['GET /api/worktrees/:worktreeId/commits'],
    },
    'history.copy-commit': {
      tests: ['apps/web/spec/integration/history-copy-commit.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/commits',
        'GET /api/worktrees/:worktreeId/commits/:oid/files',
      ],
    },
    'history.graph': {
      tests: [
        'apps/web/spec/e2e/history-graph.e2e.ts',
        'apps/web/spec/integration/history-return.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/commits',
        'GET /api/worktrees/:worktreeId/commits/:oid/files',
      ],
    },
    'history.list': {
      tests: [
        'apps/web/spec/integration/history-list.test.tsx',
        'apps/web/spec/integration/history-search.test.tsx',
        'packages/client/src/features/history/rules/search.spec.ts',
        'packages/client/src/features/history/commands/search-older-commits.spec.ts',
        'apps/web/spec/integration/history-keyboard.test.tsx',
        'apps/web/spec/integration/history-return.test.tsx',
      ],
      api: ['GET /api/worktrees/:worktreeId/commits'],
    },
    'history.open-commit': {
      tests: ['apps/web/spec/integration/history-open-commit.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/commits',
        'GET /api/worktrees/:worktreeId/commits/:oid/files',
        'POST /api/worktrees/:worktreeId/commits/:oid/diffs',
      ],
    },
    'projects.hide-file': {
      tests: ['apps/web/spec/integration/projects-hide-file.test.tsx'],
      api: [
        'GET /api/projects/:projectId/file-preferences',
        'PUT /api/projects/:projectId/file-preferences',
      ],
    },
    'projects.manual-selection': {
      tests: ['apps/web/spec/integration/projects-open-folder.test.tsx'],
      api: ['GET /api/projects/folders', 'POST /api/projects'],
    },
    'projects.open-folder': {
      tests: [
        'apps/web/spec/e2e/projects-reconnect.desktop.e2e.ts',
        'apps/web/spec/e2e/projects-open-folder.e2e.ts',
        'apps/web/spec/integration/projects-open-folder.test.tsx',
        'apps/server/spec/projects-reconnection-retention.spec.ts',
      ],
      api: ['GET /api/projects/folders', 'POST /api/projects'],
    },
    'projects.open-linked-worktree': {
      tests: ['apps/web/spec/e2e/projects-open-linked-worktree.e2e.ts'],
      api: ['DELETE /api/projects/:projectId', 'POST /api/projects'],
    },
    'projects.pull-request-document': {
      tests: [
        'apps/desktop/spec/e2e/images.e2e.ts',
        'apps/web/spec/e2e/projects-pr-state.e2e.ts',
        'apps/web/spec/e2e/projects-pr-artifacts.e2e.ts',
        'apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts',
        'apps/web/spec/e2e/review-archive.e2e.ts',
      ],
      api: [
        'GET /api/projects/:projectId/pull-requests/:number',
        'POST /api/projects/:projectId/pull-requests/:number/archive',
        'POST /api/projects/:projectId/pull-requests/:number/merge',
        'GET /api/projects/:projectId/pull-requests/:number/status',
        'GET /api/projects/:projectId/pull-requests/:number/jobs/:jobId/log',
        'GET /api/projects/:projectId/pull-requests/:number/artifacts',
        'GET /api/projects/:projectId/pull-requests/:number/artifacts/:artifact',
        'POST /api/projects/:projectId/pull-requests/:number/rerun',
        'POST /api/projects/:projectId/pull-requests/:number/comments',
      ],
    },
    'projects.remove': {
      tests: [
        'apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts',
        'apps/web/spec/e2e/projects-remove.e2e.ts',
        'apps/web/spec/e2e/projects-retry.e2e.ts',
        'apps/web/spec/integration/projects-remove.test.tsx',
      ],
      api: ['POST /api/inventory/refresh', 'DELETE /api/projects/:projectId'],
    },
    'projects.rename': {
      tests: [
        'apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts',
        'apps/web/spec/integration/projects-rename.test.tsx',
      ],
      api: ['PATCH /api/projects/:projectId'],
    },
    'projects.review-pull-request': {
      tests: [
        'apps/server/spec/integration/projects-pull-request-worktree.integration.ts',
        'packages/git/src/actions/commands/add-pull-request-worktree.spec.ts',
        'packages/projects/src/services/open-pull-request-worktree-service.spec.ts',
        'packages/client/src/features/projects/rules/pull-request.spec.ts',
      ],
      api: [
        'GET /api/projects/:projectId/pull-requests',
        'POST /api/projects/:projectId/pull-requests/:number/worktree',
        'POST /api/worktrees/:worktreeId/walkthrough',
      ],
    },
    'projects.search': {
      tests: [
        'apps/web/spec/e2e/projects-search.e2e.ts',
        'apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts',
        'apps/web/spec/e2e/truncated-text.e2e.ts',
        'apps/web/spec/e2e/projects-manage.e2e.ts',
        'apps/web/spec/e2e/projects-retry.e2e.ts',
        'packages/client/src/features/projects/queries/worktree-navigator.spec.ts',
        'apps/web/spec/e2e/projects-recent-rows.e2e.ts',
        'apps/web/spec/e2e/projects-label-containment.e2e.ts',
        'apps/web/spec/e2e/review-archive.e2e.ts',
        'apps/web/spec/e2e/projects-pr-state.e2e.ts',
        'packages/client/src/features/projects/rules/worktree-actions.spec.ts',
      ],
      api: [
        'GET /api/inventory',
        'GET /api/change-counts',
        'GET /api/projects/:projectId/pull-requests/:number/checks',
      ],
    },
    'projects.worktree-actions': {
      tests: ['apps/web/spec/e2e/projects-worktree-actions.e2e.ts'],
      api: [
        'GET /api/worktrees/:worktreeId/branch-bases',
        'GET /api/review-git-settings',
        'POST /api/worktrees/:worktreeId/git/actions',
        'POST /api/worktrees/:worktreeId/delete',
      ],
    },
    'reviews.mark-all': {
      tests: ['apps/web/spec/integration/reviews-mark-all.test.tsx'],
      api: [
        'DELETE /api/worktrees/:worktreeId/reviewed-bulk',
        'GET /api/worktrees/:worktreeId/reviewed',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'reviews.by-keyboard': {
      tests: ['apps/web/spec/integration/reviews-by-keyboard.test.tsx'],
      api: [
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
        'POST /api/worktrees/:worktreeId/comments',
      ],
    },
    'reviews.mark-file': {
      tests: ['apps/web/spec/integration/reviews-mark-file.test.tsx'],
      api: [
        'DELETE /api/worktrees/:worktreeId/reviewed-bulk',
        'GET /api/worktrees/:worktreeId/reviewed',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'reviews.open-to-side': {
      tests: [
        'apps/web/spec/integration/reviews-open-to-side.test.tsx',
        'apps/web/spec/integration/reviews-split-shortcuts.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/text',
        'GET /api/worktrees/:worktreeId/commits',
        'GET /api/worktrees/:worktreeId/commits/:oid/files',
        'POST /api/worktrees/:worktreeId/commits/:oid/diffs',
        'POST /api/worktrees/:worktreeId/changes/diffs',
        'GET /api/projects/:projectId/file-preferences',
        'PUT /api/projects/:projectId/file-preferences',
      ],
    },
    'reviews.reload-layout': {
      tests: [
        'apps/web/spec/e2e/reviews-reload-layout.e2e.ts',
        'apps/web/spec/e2e/reviews-unfinished-comment.e2e.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/changes/diffs',
      ],
    },
    'reviews.supporting-files': {
      tests: [
        'apps/web/spec/e2e/reviews-supporting-files.e2e.ts',
        'packages/client/src/features/changes/rules/supporting-files.spec.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/changes',
        'PATCH /api/review-git-settings',
      ],
    },
    'reviews.split-shortcuts': {
      tests: [
        'apps/web/spec/integration/reviews-split-shortcuts.test.tsx',
        'apps/web/spec/integration/reviews-document-navigation.test.tsx',
        'apps/web/spec/integration/files-editor-reopen.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/text',
      ],
    },
    'reviews.overview': {
      tests: [
        'apps/web/spec/e2e/walkthroughs-overview.e2e.ts',
        'apps/server/spec/integration/walkthroughs-overview.integration.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/walkthrough-overview',
        'GET /api/worktrees/:worktreeId/walkthrough-overview/pages/:pageId',
        'DELETE /api/worktrees/:worktreeId/walkthrough-overview',
      ],
    },
    'reviews.walkthrough-page': {
      tests: [
        'apps/web/spec/integration/walkthroughs-page.test.tsx',
        'apps/web/spec/integration/walkthrough-steps.test.tsx',
        'apps/web/spec/integration/walkthrough-writer-availability.test.tsx',
        'apps/web/spec/integration/walkthrough-conversations.test.tsx',
        'apps/server/spec/integration/walkthroughs-fake-writer.integration.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/walkthrough',
        'POST /api/worktrees/:worktreeId/walkthrough',
        'GET /api/worktrees/:worktreeId/walkthrough/:runId/assets/:assetId',
        'PUT /api/worktrees/:worktreeId/walkthrough/:runId/steps/:step/decision',
        'GET /api/worktrees/:worktreeId/branch-changes',
      ],
    },
  },
  '/$': {
    'app.not-found': {
      tests: ['apps/web/spec/e2e/app-routing.e2e.ts'],
      api: ['GET /api/inventory'],
    },
  },
  '/$projectId/$worktreeId': {
    'access.restore-outage': {
      tests: [
        'apps/web/spec/e2e/access-restore-outage.e2e.ts',
        'packages/client/src/features/access/queries/local-connection.spec.ts',
      ],
      api: ['GET /api/inventory', 'GET /api/environment'],
    },
    'files.edit-conflict': {
      tests: ['apps/web/spec/integration/files-edit-conflict.test.tsx'],
      api: ['POST /api/worktrees/:worktreeId/files'],
    },
    'files.edit': {
      tests: [
        'apps/web/spec/integration/files-edit.test.tsx',
        'apps/web/spec/integration/pierre-editor-input.test.tsx',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.editor-reopen': {
      tests: ['apps/web/spec/integration/files-editor-reopen.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/files',
      ],
    },
    'files.find-refresh': {
      tests: ['apps/web/spec/integration/files-find-refresh.test.tsx'],
      api: ['GET /api/worktrees/:worktreeId/text'],
    },
    'files.find': {
      tests: ['apps/web/spec/integration/files-find.test.tsx'],
      api: ['GET /api/worktrees/:worktreeId/text'],
    },
    'files.html-preview': {
      tests: [
        'apps/web/spec/integration/files-html-preview.test.tsx',
        'apps/web/spec/e2e/files-html-preview.e2e.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/preview-assets',
        'GET /api/worktrees/:worktreeId/preview-file',
      ],
    },
    'files.image-preview': {
      tests: ['apps/web/spec/integration/files-image-preview.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/asset',
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/preview-file',
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/preview-assets',
      ],
    },
    'files.markdown-preview': {
      tests: ['apps/web/spec/integration/files-markdown-preview.test.tsx'],
      api: [
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/worktrees/:worktreeId/preview-assets',
        'GET /api/worktrees/:worktreeId/preview-file',
      ],
    },
    'reviews.changed-file-menu': {
      tests: ['apps/web/spec/integration/reviews-changed-file-menu.test.tsx'],
      api: [
        'DELETE /api/worktrees/:worktreeId/reviewed-bulk',
        'GET /api/worktrees/:worktreeId/file-commits',
        'GET /api/worktrees/:worktreeId/reviewed',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
    'reviews.side-panel': {
      tests: [
        'apps/web/spec/integration/reviews-side-panel.test.tsx',
        'apps/web/spec/integration/history-list.test.tsx',
        'apps/web/spec/e2e/projects-pr-state.e2e.ts',
      ],
      api: [
        'GET /api/worktrees/:worktreeId/changes',
        'GET /api/worktrees/:worktreeId/commits',
      ],
    },
    'reviews.workspace-shell': {
      tests: [
        'apps/web/spec/e2e/workspace-shell.e2e.ts',
        'apps/web/spec/e2e/reviews-tab-keyboard.e2e.ts',
      ],
      api: ['GET /api/inventory', 'GET /api/worktrees/:worktreeId/text'],
    },
  },
  '/component-library': {
    'app.component-library': {
      tests: ['apps/web/spec/e2e/app-component-library.e2e.ts'],
      api: [],
    },
  },
  '/pair': {
    'access.foreign-link': {
      tests: ['apps/web/spec/e2e/access-foreign-link.e2e.ts'],
      api: ['GET /api/health'],
    },
    'access.pair-open-page': {
      tests: ['apps/web/spec/e2e/access-pair-open-page.e2e.ts'],
      api: ['GET /api/health', 'GET /api/inventory', 'POST /api/pair'],
    },
    'access.pairing': {
      tests: [
        'apps/web/spec/e2e/access-pairing-states.e2e.ts',
        'apps/web/spec/e2e/access-pairing.e2e.ts',
        'apps/web/spec/e2e/access-pair-open-page.e2e.ts',
      ],
      api: [
        'GET /api/health',
        'GET /api/session',
        'GET /api/inventory',
        'POST /api/pair',
      ],
    },
  },
  '/remotes/$environmentId/$projectId/$worktreeId': {
    'projects.open-remote': {
      shell: 'desktop',
      tests: ['apps/web/spec/e2e/projects-open-remote.desktop.e2e.ts'],
      api: [
        'GET /api/environment',
        'GET /api/inventory',
        'GET /api/projects/folders',
        'POST /api/pair',
        'POST /api/projects',
      ],
    },
    'projects.remote-workspace': {
      shell: 'desktop',
      tests: [
        'packages/client/src/features/live/commands/live-queries.spec.ts',
        'apps/web/spec/integration/access-remote-access.test.tsx',
        'apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts',
      ],
      api: [
        'DELETE /api/worktrees/:worktreeId/reviewed-bulk',
        'GET /api/environment',
        'GET /api/inventory',
        'GET /api/live',
        'GET /api/worktrees/:worktreeId/directory',
        'GET /api/worktrees/:worktreeId/reviewed',
        'GET /api/worktrees/:worktreeId/text',
        'POST /api/live/tickets',
        'POST /api/pair',
        'PUT /api/worktrees/:worktreeId/reviewed-bulk',
      ],
    },
  },
  '/settings': {
    'app.settings-entry': {
      tests: [
        'apps/web/spec/e2e/app-settings-page.desktop.e2e.ts',
        'apps/web/spec/integration/settings-preferences.test.tsx',
      ],
      api: [],
    },
  },
  '/settings/$section': {
    'access.device-trust': {
      shell: 'desktop',
      tests: [
        'apps/web/spec/e2e/access-device-trust.desktop.e2e.ts',
        'apps/web/spec/e2e/access-ways-in-permission.desktop.e2e.ts',
      ],
      api: [
        'GET /api/access',
        'POST /api/access/revoke',
        'POST /api/access/trust',
        'POST /api/access/ways-in-permission',
        'POST /api/pairings',
      ],
    },
    'access.remote-access': {
      shell: 'desktop',
      tests: ['apps/web/spec/integration/access-remote-access.test.tsx'],
      api: ['GET /api/remote-access', 'PATCH /api/remote-access'],
    },
    'access.remote-computers': {
      tests: [
        'apps/web/spec/e2e/access-remote-computers.desktop.e2e.ts',
        'apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts',
      ],
      api: ['POST /api/pair', 'GET /api/environment', 'GET /api/session'],
    },
    'access.remote-update': {
      tests: [
        'apps/web/spec/e2e/access-service-ahead.e2e.ts',
        'apps/web/spec/e2e/access-remote-update.desktop.e2e.ts',
        'apps/web/spec/e2e/access-app-update.desktop.e2e.ts',
      ],
      api: ['GET /api/service/update', 'POST /api/service/update'],
    },
    'access.service-update': {
      tests: [
        'apps/web/spec/integration/access-service-update.test.tsx',
        'packages/client/src/features/access/queries/settings-update-matrix.spec.ts',
      ],
      api: ['GET /api/service/update', 'POST /api/service/update'],
    },
    'access.share': {
      shell: 'desktop',
      tests: ['apps/web/spec/e2e/access-share.desktop.e2e.ts'],
      api: [
        'GET /api/access',
        'GET /api/inventory',
        'GET /api/remote-access',
        'PATCH /api/remote-access',
        'POST /api/access/revoke',
        'POST /api/pairings',
      ],
    },
    'app.settings-page': {
      shell: 'desktop',
      tests: [
        'apps/web/spec/e2e/app-settings-page.desktop.e2e.ts',
        'apps/web/spec/e2e/app-settings-history.e2e.ts',
        'apps/web/spec/integration/settings-dialog.test.tsx',
      ],
      api: [
        'PUT /api/projects/:projectId/walkthrough-settings',
        'GET /api/inventory',
      ],
    },
    'app.settings-scope': {
      shell: 'desktop',
      tests: [
        'apps/web/spec/e2e/app-settings-scope.desktop.e2e.ts',
        'apps/web/spec/e2e/app-settings-model.desktop.e2e.ts',
      ],
      api: ['GET /api/remote-access', 'PATCH /api/remote-access'],
    },
    'app.settings-without-sharing': {
      tests: ['apps/web/spec/e2e/app-settings-without-sharing.e2e.ts'],
      api: [
        'GET /api/access',
        'GET /api/inventory',
        'GET /api/remote-access',
        'GET /api/service/update',
      ],
    },
    'preferences.reviews-git': {
      tests: [
        'apps/web/spec/integration/settings-preferences.test.tsx',
        'apps/web/spec/e2e/reviews-supporting-files.e2e.ts',
        'apps/server/spec/integration/access-review-git-settings.integration.ts',
        'packages/client/src/features/preferences/rules/review-git-settings.spec.ts',
        'packages/client/src/features/preferences/queries/review-git-settings.spec.ts',
        'packages/client/src/features/projects/queries/worktree-navigator.spec.ts',
      ],
      api: [
        'GET /api/review-git-settings',
        'PATCH /api/review-git-settings',
        'GET /api/projects/:projectId/github-account',
        'PUT /api/projects/:projectId/github-account',
      ],
    },
    'projects.walkthrough-settings': {
      tests: [
        'apps/server/spec/integration/walkthrough-settings.integration.ts',
        'apps/server/spec/integration/walkthroughs-restart.integration.ts',
        'packages/agents/src/walkthrough-writing/installed-walkthrough-model-reader.spec.ts',
        'apps/web/spec/integration/projects-rename.test.tsx',
        'packages/client/src/features/projects/rules/walkthrough-writer.spec.ts',
        'apps/web/spec/integration/walkthrough-writer-availability.test.tsx',
      ],
      api: [
        'GET /api/walkthrough-settings',
        'PUT /api/walkthrough-settings',
        'PUT /api/projects/:projectId/walkthrough-settings',
        'GET /api/inventory',
      ],
    },
  },
  '/settings/$section/$environmentId': {
    'access.remote-detail': {
      tests: ['apps/web/spec/e2e/access-remote-detail.desktop.e2e.ts'],
      api: [
        'GET /api/environment',
        'GET /api/session',
        'POST /api/pair',
        'GET /api/remote-access',
        'PATCH /api/remote-access',
        'GET /api/access',
        'PUT /api/environment/name',
        'PUT /api/environment/icon',
      ],
    },
  },
} as const satisfies Record<keyof FileRoutesByTo, Page>;
