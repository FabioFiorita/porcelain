import type { WorktreeConnection } from './connection.ts';

type ReviewScope = { projectId: string; worktreeId: string };

export const queryKeys = {
  withIdentity: (key: readonly unknown[], connection: WorktreeConnection) =>
    [...key, ...(connection.cacheIdentity ?? [])] as const,
  worktreeSurface: (
    connection: WorktreeConnection,
    scope: ReviewScope,
    surface: readonly unknown[],
  ) =>
    queryKeys.withIdentity(
      queryKeys.reviewSurface(connection.environmentId, scope, surface),
      connection,
    ),
  worktreeReads: (
    connection: WorktreeConnection,
    scope: ReviewScope,
    surface: readonly unknown[],
  ) => [
    queryKeys.environment(connection.environmentId),
    ...queryKeys.worktreeNotices(connection, scope, surface),
  ],
  worktreeNotices: (
    connection: WorktreeConnection,
    scope: ReviewScope,
    surface: readonly unknown[],
  ) => [
    queryKeys.review(connection.environmentId, scope),
    queryKeys.reviewSurface(
      connection.environmentId,
      scope,
      surface.slice(0, 1),
    ),
    queryKeys.reviewSurface(connection.environmentId, scope, surface),
  ],
  connectedInventory: (connection: WorktreeConnection) =>
    queryKeys.withIdentity(
      queryKeys.inventory(connection.environmentId),
      connection,
    ),
  projectPullRequests: (environmentId: string, projectId?: string) =>
    [
      'project-pull-requests',
      environmentId,
      ...(projectId ? [projectId] : []),
    ] as const,
  environment: (environmentId: string) =>
    ['environment', environmentId] as const,
  walkthroughWriterCatalog: (environmentId: string) =>
    ['walkthrough-writer-catalog', environmentId] as const,
  reviewGitSettings: (environmentId: string) =>
    ['review-git-settings', environmentId] as const,
  filePreferences: (environmentId: string, projectId: string) =>
    ['review', environmentId, projectId, 'file-preferences'] as const,
  inventory: (environmentId: string | undefined) =>
    ['inventory', environmentId] as const,
  worktreeInventory: (environmentId: string) =>
    ['worktree-inventory', environmentId] as const,
  reviewProject: (environmentId: string, projectId: string) =>
    ['review', environmentId, projectId] as const,
  review: (environmentId: string, scope: ReviewScope) =>
    [
      ...queryKeys.reviewProject(environmentId, scope.projectId),
      scope.worktreeId,
    ] as const,
  reviewSurface: (
    environmentId: string,
    scope: ReviewScope,
    surface: readonly unknown[],
  ) => [...queryKeys.review(environmentId, scope), ...surface] as const,
};

export const fileSurfaces: ReadonlySet<string> = new Set([
  'changes',
  'directory',
  'text',
  'paths',
  'git-status',
  'change-count',
  'asset',
  'html-preview',
  'step-lines',
]);

export const gitSurfaces: ReadonlySet<string> = new Set([
  'changes',
  'git-status',
  'change-count',
  'paths',
  'step-lines',
]);
