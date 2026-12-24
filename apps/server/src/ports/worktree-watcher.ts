export type WatchedWorktree = {
  projectId: string;
  worktreeId: string;
  root: string;
  available: boolean;
  administrativeDirectory: string | undefined;
};

export type WatchedProject = {
  projectId: string;
  commonDirectory: string;
};

export type WatchedWorktreeLookup = { worktreeId: string };

export type WatchedProjectLookup = { projectId: string };

export type IgnoreRulesRefresh = 'unchanged' | 'changed';

export type FollowedPathsCoverage = 'unchanged' | 'grown';

export type FileWatch = {
  follow(paths: readonly string[]): Effect.Effect<FollowedPathsCoverage>;
  refreshIgnoreRules(): Effect.Effect<IgnoreRulesRefresh>;
};

export type FileWatchRequest = {
  worktree: WatchedWorktree;
  changed: (paths: readonly string[]) => void;
};

export type RepositoryChange = {
  readonly checkouts: 'every' | ReadonlySet<string>;
  readonly inventory: boolean;
  readonly ignoreRules: boolean;
};

export type RepositoryWatchRequest = {
  project: WatchedProject;
  changed: (change: RepositoryChange) => void;
};

export interface WorktreeWatcher {
  findWorktree(
    input: WatchedWorktreeLookup,
  ): Effect.Effect<WatchedWorktree | undefined>;
  findProject(
    input: WatchedProjectLookup,
  ): Effect.Effect<WatchedProject | undefined>;
  watchFiles(
    input: FileWatchRequest,
  ): Effect.Effect<FileWatch, never, Scope.Scope>;
  watchRepository(
    input: RepositoryWatchRequest,
  ): Effect.Effect<void, never, Scope.Scope>;
}

export const WorktreeWatcher = Context.Service<
  '@porcelain/server/WorktreeWatcher',
  WorktreeWatcher
>('@porcelain/server/WorktreeWatcher');
import { Context, type Effect, type Scope } from 'effect';
