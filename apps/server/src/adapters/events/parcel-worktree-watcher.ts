import { fileWatchPaths } from './file-watch-paths.ts';
import {
  administrativeDirectory,
  everyRepositoryChange,
  repositoryChange,
} from './repository-change-paths.ts';
import { watch as watchDirectory } from 'node:fs';
import {
  Effect,
  Exit,
  FileSystem,
  Layer,
  Path,
  RcMap,
  Scope,
  Semaphore,
} from 'effect';
import {
  makeWatchHost,
  type WatchHostChange,
  type WatchHostSettings,
} from './watch-host-client.ts';
import type { Limits } from '../../config/limits.ts';
import {
  listIgnoredPaths,
  listNestedCheckouts,
} from '@porcelain/git/inspection';
import { captureGitPlatform } from '@porcelain/git/discovery';
import type { WorktreeAccessReader } from '@porcelain/kernel/ports';
import type {
  ListableProject,
  ListedWorktree,
} from '@porcelain/projects/models';
import {
  WorktreeWatcher,
  type FileWatch,
  type FollowedPathsCoverage,
  type IgnoreRulesRefresh,
} from '../../ports/worktree-watcher.ts';

type Subscription = { readonly unsubscribe: Effect.Effect<void> };
type FileWatchState = {
  root: string;
  ignored: string[];
  explicit: string[];
  subscription: Subscription | undefined;
  supplements: Map<string, Scope.Closeable>;
  changed: (paths: readonly string[]) => void;
  closed: boolean;
};

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((path, index) => path === right[index])
  );
}

export const parcelWorktreeWatcherLayer = (options: {
  worktrees: WorktreeAccessReader<ListedWorktree>;
  projects: () => readonly ListableProject[];
  gitDirectory: string;
  isTemporaryWrite: (path: string) => boolean;
  limits: Limits['git'];
  host: WatchHostSettings;
}) =>
  Layer.effect(
    WorktreeWatcher,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      const fsCapability = yield* FileSystem.FileSystem;
      const pathCapability = yield* Path.Path;
      const host = yield* makeWatchHost(options.host);
      const turns = yield* RcMap.make({
        lookup: (_directory: string) => Semaphore.make(1),
        idleTimeToLive: 0,
      });
      const inTurn = <A>(directory: string, work: Effect.Effect<A>) =>
        Effect.scoped(
          Effect.flatMap(RcMap.get(turns, directory), (gate) =>
            gate.withPermit(Effect.uninterruptible(work)),
          ),
        );
      const listUnwatchedPaths = (root: string) =>
        Effect.all([
          listIgnoredPaths(root, options.limits),
          listNestedCheckouts(root, options.limits),
        ]).pipe(
          Effect.map(([ignored, nested]) => [...ignored, ...nested]),
          provideGit,
          Effect.orDie,
        );
      const subscribe = Effect.fn('ParcelWorktreeWatcher.subscribe')(function* (
        directory: string,
        changed: WatchHostChange,
        ignore: readonly string[],
      ) {
        const subscription = yield* inTurn(
          directory,
          host.subscribe(directory, ignore, changed).pipe(Effect.orDie),
        );
        return {
          unsubscribe: inTurn(directory, subscription.unsubscribe),
        };
      });
      const subscribeFiles = (
        state: FileWatchState,
        ignored: readonly string[],
      ) =>
        subscribe(
          state.root,
          (failure, events) => {
            if (state.closed) return;
            if (failure !== undefined) return state.changed([]);
            const paths = fileWatchPaths(
              state.root,
              events,
              options.isTemporaryWrite,
            );
            if (paths) state.changed(paths);
          },
          [
            pathCapability.join(state.root, options.gitDirectory),
            ...ignored.map((path) => pathCapability.join(state.root, path)),
          ],
        );
      const refreshSupplements = Effect.fn(
        'ParcelWorktreeWatcher.refreshSupplements',
      )(function* (
        state: FileWatchState,
        scope: Scope.Scope,
      ): Effect.fn.Return<FollowedPathsCoverage> {
        let coverage: FollowedPathsCoverage = 'unchanged';
        const ignored = state.explicit.filter((path) =>
          state.ignored.some(
            (root) => path === root || path.startsWith(`${root}/`),
          ),
        );
        const directories = new Set<string>();
        for (const path of ignored) {
          const absolute = pathCapability.resolve(state.root, path);
          if (
            absolute !== state.root &&
            !absolute.startsWith(
              `${pathCapability.resolve(state.root)}${pathCapability.sep}`,
            )
          )
            continue;
          const info = yield* fsCapability
            .stat(absolute)
            .pipe(Effect.catch(() => Effect.succeed(undefined)));
          directories.add(
            info?.type === 'Directory'
              ? absolute
              : pathCapability.dirname(absolute),
          );
        }
        if (state.closed) return coverage;
        for (const [directory, supplement] of state.supplements) {
          if (directories.has(directory)) continue;
          yield* Scope.close(supplement, Exit.void);
          state.supplements.delete(directory);
        }
        for (const directory of directories) {
          if (state.supplements.has(directory)) continue;
          coverage = 'grown';
          const supplement = yield* Scope.fork(scope);
          state.supplements.set(directory, supplement);
          const watched = yield* Effect.acquireRelease(
            Effect.sync(() => {
              const watcher = watchDirectory(directory, (event, filename) => {
                if (state.closed || (event !== 'change' && event !== 'rename'))
                  return;
                const absolute = filename
                  ? pathCapability.resolve(directory, filename.toString())
                  : directory;
                const paths = fileWatchPaths(
                  state.root,
                  [{ path: absolute }],
                  options.isTemporaryWrite,
                );
                if (paths) state.changed(paths);
              });
              watcher.on('error', () => {
                watcher.close();
                if (state.supplements.get(directory) === supplement)
                  state.supplements.delete(directory);
              });
              return watcher;
            }),
            (watcher) => Effect.sync(() => watcher.close()),
          ).pipe(
            Effect.provideService(Scope.Scope, supplement),
            Effect.catchDefect(() => Effect.succeed(undefined)),
          );
          if (!watched) {
            state.supplements.delete(directory);
            yield* Scope.close(supplement, Exit.void);
          }
        }
        return coverage;
      });
      const readAdministrativeDirectory = Effect.fn(
        'ParcelWorktreeWatcher.readAdministrativeDirectory',
      )(function* (root: string) {
        const dotGit = pathCapability.join(root, options.gitDirectory);
        const info = yield* fsCapability
          .stat(dotGit)
          .pipe(Effect.catch(() => Effect.succeed(undefined)));
        if (info?.type === 'Directory')
          return administrativeDirectory({ kind: 'directory' });
        if (info?.type !== 'File') return undefined;
        const text = yield* fsCapability
          .readFileString(dotGit)
          .pipe(Effect.catch(() => Effect.succeed('')));
        const gitdir = /^gitdir:\s*(.+?)\s*$/m.exec(text)?.[1];
        return gitdir === undefined
          ? undefined
          : administrativeDirectory({ kind: 'file', gitdir });
      });
      const refreshIgnoreRules = Effect.fn(
        'ParcelWorktreeWatcher.refreshIgnoreRules',
      )(function* (
        state: FileWatchState,
        scope: Scope.Scope,
      ): Effect.fn.Return<IgnoreRulesRefresh> {
        if (state.closed) return 'unchanged';
        const ignored = yield* listUnwatchedPaths(state.root);
        if (sameList(ignored, state.ignored)) return 'unchanged';
        if (state.subscription) yield* state.subscription.unsubscribe;
        state.subscription = undefined;
        const opened = yield* Effect.exit(subscribeFiles(state, ignored));
        if (Exit.isFailure(opened)) {
          const restored = yield* subscribeFiles(state, state.ignored);
          if (state.closed) yield* restored.unsubscribe;
          else state.subscription = restored;
          return yield* Effect.failCause(opened.cause);
        }
        if (state.closed) {
          yield* opened.value.unsubscribe;
          return 'unchanged';
        }
        state.subscription = opened.value;
        state.ignored = [...ignored];
        yield* refreshSupplements(state, scope);
        return 'changed';
      });
      return {
        findWorktree: Effect.fn('ParcelWorktreeWatcher.findWorktree')(
          function* (input) {
            const check = yield* options.worktrees.known({
              worktreeId: input.worktreeId,
            });
            if (check.kind !== 'found') return undefined;
            return {
              projectId: check.worktree.projectId,
              worktreeId: check.worktree.id,
              root: check.worktree.path,
              available: check.worktree.available,
              administrativeDirectory: yield* readAdministrativeDirectory(
                check.worktree.path,
              ),
            };
          },
        ),
        findProject: Effect.fn('ParcelWorktreeWatcher.findProject')((input) =>
          Effect.sync(() => {
            const project = options
              .projects()
              .find((entry) => entry.id === input.projectId);
            return project
              ? {
                  projectId: project.id,
                  commonDirectory: project.commonDirectory,
                }
              : undefined;
          }),
        ),
        watchFiles: Effect.fn('ParcelWorktreeWatcher.watchFiles')(
          function* (input) {
            const scope = yield* Effect.scope;
            const state: FileWatchState = {
              root: input.worktree.root,
              ignored: yield* listUnwatchedPaths(input.worktree.root),
              explicit: [],
              subscription: undefined,
              supplements: new Map(),
              changed: input.changed,
              closed: false,
            };
            yield* Effect.acquireRelease(
              Effect.uninterruptible(
                Effect.gen(function* () {
                  state.subscription = yield* subscribeFiles(
                    state,
                    state.ignored,
                  );
                  return state;
                }),
              ),
              (current) =>
                Effect.gen(function* () {
                  current.closed = true;
                  for (const supplement of current.supplements.values())
                    yield* Scope.close(supplement, Exit.void);
                  current.supplements.clear();
                  if (current.subscription)
                    yield* current.subscription.unsubscribe;
                  current.subscription = undefined;
                }),
            );
            return {
              follow: (paths) =>
                Effect.uninterruptible(
                  Effect.gen(function* () {
                    state.explicit = [...paths];
                    return yield* refreshSupplements(state, scope);
                  }),
                ),
              refreshIgnoreRules: () =>
                Effect.uninterruptible(refreshIgnoreRules(state, scope)),
            } satisfies FileWatch;
          },
        ),
        watchRepository: Effect.fn('ParcelWorktreeWatcher.watchRepository')(
          function* (input) {
            const unpublished = [
              'objects',
              pathCapability.join('lfs', 'objects'),
              'hooks',
              'logs',
              'worktrees/*/logs/**',
              'fsmonitor--daemon',
              'fsmonitor--daemon.ipc',
            ];
            yield* Effect.acquireRelease(
              subscribe(
                input.project.commonDirectory,
                (failure, events) => {
                  const change =
                    failure === undefined
                      ? repositoryChange(input.project.commonDirectory, events)
                      : everyRepositoryChange;
                  if (change) input.changed(change);
                },
                unpublished.map((path) =>
                  path.includes('*')
                    ? path
                    : pathCapability.join(input.project.commonDirectory, path),
                ),
              ),
              (subscription) => subscription.unsubscribe,
            );
          },
        ),
      } satisfies WorktreeWatcher;
    }),
  );
