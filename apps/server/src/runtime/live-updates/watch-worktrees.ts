import {
  Cause,
  Context,
  type Duration,
  Effect,
  Exit,
  type Fiber,
  Layer,
  Queue,
  Ref,
  Scope,
  SynchronizedRef,
} from 'effect';
import {
  AnnounceWorktreeChangeUseCasePort,
  type WorktreeChange,
} from '../../ports/announce-worktree-change-use-case-port.ts';
import type {
  FollowedTargets,
  WatchRequest,
} from '../../ports/followed-targets.ts';
import { InventoryScan } from '../../ports/inventory-scan.ts';
import { LiveRevision } from '../../ports/live-revision.ts';
import { Logger } from '../../ports/logger.ts';
import type { OpenWorktrees } from '../../ports/open-worktrees.ts';
import {
  WorktreeWatcher,
  type FileWatch,
  type RepositoryChange,
  type WatchedProject,
  type WatchedWorktree,
} from '../../ports/worktree-watcher.ts';
import type { OpenedWatch, WatchOpener } from '../../ports/watch-demand.ts';

type WatchWorktreesOptions = {
  maxConnections: number;
  maxWatchedWorktrees: number;
  eventBuffer: number;
  burst: Duration.Duration;
  linger: Duration.Duration;
};

type Demand = {
  projects: Set<string>;
  worktrees: Map<string, ReadonlySet<string>>;
  closed: boolean;
};

type WorktreeEntry = {
  worktree: WatchedWorktree;
  scope: Scope.Closeable;
  watch: FileWatch;
  demands: Map<Demand, ReadonlySet<string>>;
  pendingPaths: Set<string>;
  unknownPaths: boolean;
  timer: Fiber.Fiber<void> | undefined;
  released: symbol | undefined;
};

type ProjectEntry = {
  project: WatchedProject;
  scope: Scope.Closeable;
  demands: Set<Demand>;
  pending: RepositoryChange | undefined;
  timer: Fiber.Fiber<void> | undefined;
  released: symbol | undefined;
};

type WatchEvent =
  | { kind: 'files'; entry: WorktreeEntry; paths: readonly string[] }
  | { kind: 'repository'; entry: ProjectEntry; change: RepositoryChange }
  | { kind: 'flush-files'; entry: WorktreeEntry }
  | { kind: 'flush-repository'; entry: ProjectEntry }
  | {
      kind: 'linger-ended';
      entry: WorktreeEntry | ProjectEntry;
      release: symbol;
    };

type Registry = {
  stopped: boolean;
  demands: Set<Demand>;
  worktrees: Map<string, WorktreeEntry>;
  projects: Map<string, ProjectEntry>;
};

function changesIgnoreRules(path: string): boolean {
  return path === '.gitignore' || path.endsWith('/.gitignore');
}

function combined(
  earlier: RepositoryChange | undefined,
  later: RepositoryChange,
): RepositoryChange {
  if (!earlier) return later;
  return {
    checkouts:
      earlier.checkouts === 'every' || later.checkouts === 'every'
        ? 'every'
        : new Set([...earlier.checkouts, ...later.checkouts]),
    inventory: earlier.inventory || later.inventory,
    ignoreRules: earlier.ignoreRules || later.ignoreRules,
  };
}

function touches(change: RepositoryChange, worktree: WatchedWorktree) {
  return (
    change.checkouts === 'every' ||
    worktree.administrativeDirectory === undefined ||
    change.checkouts.has(worktree.administrativeDirectory)
  );
}

export class WatchWorktrees extends Context.Service<
  WatchWorktrees,
  WatchOpener & OpenWorktrees & { readonly close: () => Effect.Effect<void> }
>()('@porcelain/server/WatchWorktrees') {
  static readonly layer = (options: WatchWorktreesOptions) =>
    Layer.effect(
      WatchWorktrees,
      Effect.gen(function* () {
        const watcherCapability = yield* WorktreeWatcher;
        const announceCapability = yield* AnnounceWorktreeChangeUseCasePort;
        const scanCapability = yield* InventoryScan;
        const loggerCapability = yield* Logger;
        const revision = yield* LiveRevision;
        const workerScope = yield* Scope.make();
        const events = yield* Queue.bounded<WatchEvent>(options.eventBuffer);
        const overflowed = yield* Ref.make(false);
        const offerExternal = (event: WatchEvent) => {
          if (!Queue.offerUnsafe(events, event))
            Effect.runSync(Ref.set(overflowed, true));
        };
        const registry = yield* SynchronizedRef.make<Registry>({
          stopped: false,
          demands: new Set(),
          worktrees: new Map(),
          projects: new Map(),
        });
        const reportFailure = (cause: Cause.Cause<unknown>) =>
          Effect.sync(() =>
            loggerCapability.failure({
              kind: 'live-updates',
              error: Cause.squash(cause),
            }),
          );
        const guarded = <A, E>(work: Effect.Effect<A, E>) =>
          work.pipe(
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause)
                ? Effect.interrupt
                : reportFailure(cause),
            ),
          );
        const update = <A>(work: (state: Registry) => Effect.Effect<A>) =>
          SynchronizedRef.modifyEffect(registry, (state) =>
            Effect.uninterruptible(work(state)).pipe(
              Effect.map((value) => [value, state] as const),
            ),
          );
        const followed = (
          state: Registry,
          demand: Demand,
        ): FollowedTargets => ({
          projects: [...demand.projects],
          worktrees: [...demand.worktrees.keys()].flatMap((worktreeId) => {
            const entry = state.worktrees.get(worktreeId);
            return entry
              ? [{ projectId: entry.worktree.projectId, worktreeId }]
              : [];
          }),
        });
        const followedPaths = (entry: WorktreeEntry) => [
          ...new Set(
            [...entry.demands.values()].flatMap((paths) => [...paths]),
          ),
        ];
        const later = (wait: Duration.Duration, event: WatchEvent) =>
          Effect.forkIn(
            Effect.sleep(wait).pipe(
              Effect.andThen(Queue.offer(events, event)),
              Effect.asVoid,
            ),
            event.entry.scope,
            { startImmediately: true },
          );
        const announceChange = (change: WorktreeChange) =>
          Effect.forkIn(
            guarded(announceCapability.execute(change)),
            workerScope,
            { startImmediately: true },
          ).pipe(Effect.asVoid);
        const stop = (entry: WorktreeEntry | ProjectEntry) =>
          guarded(Scope.close(entry.scope, Exit.void));
        const linger = (entry: WorktreeEntry | ProjectEntry) => {
          const release = Symbol('linger');
          entry.released = release;
          return later(options.linger, {
            kind: 'linger-ended',
            entry,
            release,
          }).pipe(Effect.asVoid);
        };
        const followPaths = Effect.fn('WatchWorktrees.followPaths')(function* (
          entry: WorktreeEntry,
          started: boolean,
        ) {
          const coverage = yield* entry.watch.follow(followedPaths(entry));
          if (started || coverage === 'grown') yield* revision.advance();
        });
        const removeWorktree = Effect.fn('WatchWorktrees.removeWorktree')(
          function* (state: Registry, demand: Demand, worktreeId: string) {
            demand.worktrees.delete(worktreeId);
            const entry = state.worktrees.get(worktreeId);
            if (!entry) return;
            entry.demands.delete(demand);
            if (entry.demands.size > 0)
              return yield* guarded(followPaths(entry, false));
            const listed = yield* watcherCapability.findWorktree({
              worktreeId,
            });
            if (listed?.available) return yield* linger(entry);
            state.worktrees.delete(worktreeId);
            yield* stop(entry);
          },
        );
        const removeProject = Effect.fn('WatchWorktrees.removeProject')(
          function* (state: Registry, demand: Demand, projectId: string) {
            demand.projects.delete(projectId);
            const entry = state.projects.get(projectId);
            if (!entry) return;
            entry.demands.delete(demand);
            if (entry.demands.size > 0) return;
            if (yield* watcherCapability.findProject({ projectId }))
              return yield* linger(entry);
            state.projects.delete(projectId);
            yield* stop(entry);
          },
        );
        const release = (demand: Demand) =>
          update((state) =>
            Effect.gen(function* () {
              if (demand.closed) return;
              demand.closed = true;
              state.demands.delete(demand);
              for (const worktreeId of [...demand.worktrees.keys()])
                yield* removeWorktree(state, demand, worktreeId);
              for (const projectId of [...demand.projects])
                yield* removeProject(state, demand, projectId);
            }),
          );
        const queueFiles = Effect.fn('WatchWorktrees.queueFiles')(function* (
          entry: WorktreeEntry,
          paths: readonly string[],
        ) {
          if (paths.length === 0) entry.unknownPaths = true;
          for (const path of paths) entry.pendingPaths.add(path);
          if (!entry.timer)
            entry.timer = yield* later(options.burst, {
              kind: 'flush-files',
              entry,
            });
        });
        const refreshIgnoreRules = Effect.fn(
          'WatchWorktrees.refreshIgnoreRules',
        )(function* (state: Registry, entries: readonly WorktreeEntry[]) {
          for (const entry of entries) {
            if (state.worktrees.get(entry.worktree.worktreeId) !== entry)
              continue;
            const refreshed = yield* entry.watch
              .refreshIgnoreRules()
              .pipe(
                Effect.catchCause((cause) =>
                  reportFailure(cause).pipe(Effect.as('changed' as const)),
                ),
              );
            if (refreshed === 'changed') yield* queueFiles(entry, []);
          }
        });
        const process = (event: WatchEvent) =>
          update((state) =>
            Effect.gen(function* () {
              if (state.stopped) return;
              switch (event.kind) {
                case 'files':
                  if (
                    state.worktrees.get(event.entry.worktree.worktreeId) ===
                    event.entry
                  )
                    yield* queueFiles(event.entry, event.paths);
                  return;
                case 'repository':
                  if (
                    state.projects.get(event.entry.project.projectId) !==
                    event.entry
                  )
                    return;
                  event.entry.pending = combined(
                    event.entry.pending,
                    event.change,
                  );
                  if (!event.entry.timer)
                    event.entry.timer = yield* later(options.burst, {
                      kind: 'flush-repository',
                      entry: event.entry,
                    });
                  return;
                case 'flush-files': {
                  if (
                    state.worktrees.get(event.entry.worktree.worktreeId) !==
                    event.entry
                  )
                    return;
                  event.entry.timer = undefined;
                  const pending = [...event.entry.pendingPaths];
                  const ignoreRules = pending.some(changesIgnoreRules);
                  const unknown = event.entry.unknownPaths || ignoreRules;
                  event.entry.pendingPaths.clear();
                  event.entry.unknownPaths = false;
                  yield* announceChange({
                    worktreeId: event.entry.worktree.worktreeId,
                    change: 'files',
                    paths: unknown ? [] : pending,
                  });
                  if (ignoreRules)
                    yield* refreshIgnoreRules(state, [event.entry]);
                  return;
                }
                case 'flush-repository': {
                  if (
                    state.projects.get(event.entry.project.projectId) !==
                    event.entry
                  )
                    return;
                  event.entry.timer = undefined;
                  const change = event.entry.pending;
                  event.entry.pending = undefined;
                  if (!change) return;
                  const watched = [...state.worktrees.values()].filter(
                    (worktree) =>
                      worktree.worktree.projectId ===
                      event.entry.project.projectId,
                  );
                  for (const worktree of watched)
                    if (touches(change, worktree.worktree))
                      yield* announceChange({
                        worktreeId: worktree.worktree.worktreeId,
                        change: 'git',
                      });
                  if (change.inventory)
                    yield* Effect.forkIn(
                      guarded(scanCapability.execute()),
                      workerScope,
                      { startImmediately: true },
                    );
                  if (change.ignoreRules)
                    yield* refreshIgnoreRules(state, watched);
                  return;
                }
                case 'linger-ended': {
                  const { entry } = event;
                  if (entry.released !== event.release) return;
                  if ('worktree' in entry) {
                    if (
                      state.worktrees.get(entry.worktree.worktreeId) !== entry
                    )
                      return;
                    state.worktrees.delete(entry.worktree.worktreeId);
                  } else {
                    if (state.projects.get(entry.project.projectId) !== entry)
                      return;
                    state.projects.delete(entry.project.projectId);
                  }
                  yield* stop(entry);
                  return;
                }
              }
            }),
          );
        const recoverOverflow = () =>
          update((state) =>
            Effect.gen(function* () {
              if (state.stopped) return;
              const watched = [...state.worktrees.values()];
              for (const entry of watched) {
                yield* announceChange({
                  worktreeId: entry.worktree.worktreeId,
                  change: 'files',
                  paths: [],
                });
                yield* announceChange({
                  worktreeId: entry.worktree.worktreeId,
                  change: 'git',
                });
              }
              yield* Effect.forkIn(
                guarded(scanCapability.execute()),
                workerScope,
                { startImmediately: true },
              );
              yield* refreshIgnoreRules(state, watched);
            }),
          );
        yield* Effect.forkIn(
          Effect.forever(
            Effect.gen(function* () {
              const event = yield* Queue.take(events);
              yield* process(event);
              if (yield* Ref.getAndSet(overflowed, false))
                yield* recoverOverflow();
            }),
          ),
          workerScope,
        );
        const close = yield* Effect.cached(
          Effect.uninterruptible(
            Effect.gen(function* () {
              const remaining = yield* update((state) =>
                Effect.sync(() => {
                  state.stopped = true;
                  for (const demand of state.demands) {
                    demand.closed = true;
                    demand.worktrees.clear();
                    demand.projects.clear();
                  }
                  state.demands.clear();
                  const entries = [
                    ...state.worktrees.values(),
                    ...state.projects.values(),
                  ];
                  state.worktrees.clear();
                  state.projects.clear();
                  return entries;
                }),
              );
              yield* Scope.close(workerScope, Exit.void);
              yield* Queue.shutdown(events);
              yield* Effect.forEach(remaining, stop, {
                concurrency: 'unbounded',
                discard: true,
              });
            }),
          ),
        );
        yield* Effect.addFinalizer(() => close);
        const replace = (demand: Demand, request: WatchRequest) =>
          update((state) =>
            Effect.gen(function* () {
              if (demand.closed || state.stopped)
                return followed(state, demand);
              const wanted = new Map(
                request.worktrees.map((entry) => [
                  entry.worktreeId,
                  { projectId: entry.projectId, paths: new Set(entry.paths) },
                ]),
              );
              const wantedProjects = new Set([
                ...request.projects,
                ...[...wanted.values()].map((entry) => entry.projectId),
              ]);
              for (const projectId of [...demand.projects])
                if (!wantedProjects.has(projectId))
                  yield* removeProject(state, demand, projectId);
              for (const projectId of wantedProjects) {
                if (demand.projects.has(projectId)) continue;
                const existing = state.projects.get(projectId);
                if (existing) {
                  existing.released = undefined;
                  existing.demands.add(demand);
                  demand.projects.add(projectId);
                  continue;
                }
                const project = yield* watcherCapability.findProject({
                  projectId,
                });
                if (!project) continue;
                const scope = yield* Scope.fork(workerScope);
                const entry: ProjectEntry = {
                  project,
                  scope,
                  demands: new Set(),
                  pending: undefined,
                  timer: undefined,
                  released: undefined,
                };
                const opened = yield* Effect.exit(
                  watcherCapability
                    .watchRepository({
                      project,
                      changed: (change) => {
                        offerExternal({
                          kind: 'repository',
                          entry,
                          change,
                        });
                      },
                    })
                    .pipe(Effect.provideService(Scope.Scope, scope)),
                );
                if (Exit.isFailure(opened)) {
                  yield* reportFailure(opened.cause);
                  yield* stop(entry);
                  continue;
                }
                entry.demands.add(demand);
                demand.projects.add(projectId);
                state.projects.set(projectId, entry);
                yield* revision.advance();
              }
              for (const worktreeId of [...demand.worktrees.keys()])
                if (!wanted.has(worktreeId))
                  yield* removeWorktree(state, demand, worktreeId);
              for (const [worktreeId, wish] of wanted) {
                const existing = state.worktrees.get(worktreeId);
                if (existing) {
                  if (existing.worktree.projectId !== wish.projectId) continue;
                  existing.released = undefined;
                  existing.demands.set(demand, wish.paths);
                  demand.worktrees.set(worktreeId, wish.paths);
                  yield* followPaths(existing, false);
                  continue;
                }
                const worktree = yield* watcherCapability.findWorktree({
                  worktreeId,
                });
                if (
                  !worktree ||
                  !worktree.available ||
                  worktree.projectId !== wish.projectId
                )
                  continue;
                if (state.worktrees.size >= options.maxWatchedWorktrees) {
                  const idle = [...state.worktrees.values()].find(
                    (entry) => entry.demands.size === 0,
                  );
                  if (!idle) continue;
                  state.worktrees.delete(idle.worktree.worktreeId);
                  yield* stop(idle);
                }
                const scope = yield* Scope.fork(workerScope);
                let entry: WorktreeEntry | undefined;
                const earlyPaths: string[] = [];
                let changedEarly = false;
                const opened = yield* Effect.exit(
                  watcherCapability
                    .watchFiles({
                      worktree,
                      changed: (paths) => {
                        if (entry)
                          offerExternal({
                            kind: 'files',
                            entry,
                            paths,
                          });
                        else {
                          changedEarly = true;
                          earlyPaths.push(...paths);
                        }
                      },
                    })
                    .pipe(Effect.provideService(Scope.Scope, scope)),
                );
                if (Exit.isFailure(opened)) {
                  yield* reportFailure(opened.cause);
                  yield* guarded(Scope.close(scope, Exit.void));
                  continue;
                }
                entry = {
                  worktree,
                  scope,
                  watch: opened.value,
                  demands: new Map([[demand, wish.paths]]),
                  pendingPaths: new Set(),
                  unknownPaths: false,
                  timer: undefined,
                  released: undefined,
                };
                demand.worktrees.set(worktreeId, wish.paths);
                state.worktrees.set(worktreeId, entry);
                yield* followPaths(entry, true);
                if (changedEarly) yield* queueFiles(entry, earlyPaths);
              }
              return followed(state, demand);
            }),
          );
        return {
          open: Effect.fn('WatchWorktrees.open')(function* () {
            return yield* Effect.acquireRelease(
              update((state) =>
                Effect.sync((): OpenedWatch => {
                  if (
                    state.stopped ||
                    state.demands.size >= options.maxConnections
                  )
                    return { kind: 'at-capacity' };
                  const demand: Demand = {
                    projects: new Set(),
                    worktrees: new Map(),
                    closed: false,
                  };
                  state.demands.add(demand);
                  return {
                    kind: 'opened',
                    demand: {
                      replace: (request) => replace(demand, request),
                      close: () => release(demand),
                    },
                  };
                }),
              ),
              (opened) =>
                opened.kind === 'opened' ? opened.demand.close() : Effect.void,
            );
          }),
          list: () =>
            update((state) =>
              Effect.sync(() =>
                [...state.worktrees.values()].flatMap((entry) =>
                  entry.demands.size > 0 ? [entry.worktree.worktreeId] : [],
                ),
              ),
            ),
          close: () => close,
        };
      }),
    );
}
