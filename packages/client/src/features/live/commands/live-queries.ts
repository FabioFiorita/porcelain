import { currentAnswerEffect } from '../../../shared/api/stale-answer.ts';
import { OperationStore } from '../../git-actions/ports/operation-store.ts';
import type { LiveConnection } from '../ports/connection.ts';
import type { LiveNotice } from '@porcelain/contracts/access';
import {
  type Context,
  Effect,
  FiberMap,
  HashMap,
  Layer,
  Stream,
  Scope,
  Exit,
} from 'effect';
import { AsyncResult, Atom, AtomRegistry, Reactivity } from 'effect/reactivity';
import { Option } from 'effect';
import { readInventory } from '../../projects/queries/inventory.ts';
import { walkthroughActivity } from '../../walkthroughs/store/activity.ts';
import { readyWalkthrough } from '../../walkthroughs/store/ready.ts';
import { inventoryRuntime } from '../../projects/store/inventory.ts';
import {
  LIVE_PATHS_PER_WORKTREE,
  LIVE_PROJECTS,
  LIVE_WORKTREES,
} from '@porcelain/contracts/shared';
import type { ReadInventoryResponse } from '@porcelain/contracts/projects';
import { queryKeys } from '../../../shared/api/query-keys.ts';
import { noticeReadKeys } from './cache-updates.ts';
import {
  ReadSubscriptions,
  type ActiveRead,
} from '../../../shared/api/read-subscriptions.ts';
import { isTerminal } from '../../git-actions/store/operations.ts';
import {
  forgottenGitReceipt,
  readGitReceipt,
} from '../../git-actions/queries/read-receipt.ts';
import {
  GitReceiptRefresh,
  receiptRuntime,
} from '../../git-actions/commands/refresh-receipt.ts';

const LIST_ROW_SURFACE = 'change-count';

type Watched = {
  projectId: string;
  worktreeId: string;
  paths: Set<string>;
  open: boolean;
};

function liveSubscription(
  operations: Context.Service.Shape<typeof OperationStore>,
  data: ReadInventoryResponse | undefined,
  reads: Iterable<ActiveRead>,
) {
  const watched = new Map<string, Watched>();
  for (const operation of [...operations.state.value.operations.values()]) {
    if (operation.receipt && isTerminal(operation.receipt)) continue;
    watched.set(JSON.stringify([operation.projectId, operation.worktreeId]), {
      projectId: operation.projectId,
      worktreeId: operation.worktreeId,
      paths: new Set(),
      open: true,
    });
  }
  for (const read of reads) {
    const key = JSON.stringify([read.projectId, read.worktreeId]);
    const entry = watched.get(key) ?? {
      projectId: read.projectId,
      worktreeId: read.worktreeId,
      paths: new Set<string>(),
      open: false,
    };
    for (const path of read.paths) if (path !== '') entry.paths.add(path);
    entry.open ||= read.surface !== LIST_ROW_SURFACE;
    watched.set(key, entry);
  }
  const entries = [...watched.values()];
  const ranked = [
    ...entries.filter((entry) => entry.open),
    ...entries.filter((entry) => !entry.open),
  ];
  return {
    subscription: {
      projects:
        data?.projects.map((project) => project.id).slice(0, LIVE_PROJECTS) ??
        [],
      worktrees: ranked.slice(0, LIVE_WORKTREES).map((entry) => ({
        projectId: entry.projectId,
        worktreeId: entry.worktreeId,
        paths: [...entry.paths].slice(0, LIVE_PATHS_PER_WORKTREE),
      })),
    },
    unwatched: new Set(
      ranked.slice(LIVE_WORKTREES).map((entry) => entry.worktreeId),
    ),
  };
}

const connectLiveSession = Effect.fn('Live.connect')(function* (
  connection: LiveConnection,
  onUnauthorized: (() => void) | undefined,
) {
  const registry = yield* AtomRegistry.AtomRegistry;
  const reads = yield* ReadSubscriptions;
  const operations = yield* OperationStore;
  const refresh = yield* GitReceiptRefresh;
  const reactivity = yield* Reactivity.Reactivity;
  const scope = yield* Effect.acquireRelease(
    Scope.fork(connection.scope, 'sequential'),
    (scope) => Scope.close(scope, Exit.void),
  );
  const jobs = yield* FiberMap.make<string | symbol, void>().pipe(
    Effect.provideService(Scope.Scope, scope),
  );
  const run = yield* FiberMap.runtime(jobs)();
  const services =
    yield* Effect.context<Effect.Services<ReturnType<typeof readGitReceipt>>>();
  const outdated: (readonly unknown[])[] = [];
  const invalidate = (keys: readonly (readonly unknown[])[]) => {
    outdated.push(...keys);
    run(
      'invalidate',
      Effect.gen(function* () {
        while (outdated.length > 0) {
          yield* Effect.yieldNow;
          yield* reactivity.invalidate(outdated.splice(0));
        }
      }),
      { onlyIfMissing: true },
    );
  };
  const applyNotice = Effect.fn('Live.applyNotice')(function* (
    notice: LiveNotice,
  ) {
    if (notice.type === 'git-action')
      return yield* refresh.refresh(notice.receipt);
    if (notice.type === 'walkthrough-ready')
      return registry.set(readyWalkthrough, {
        runId: notice.runId,
        environmentId: connection.environmentId,
        projectId: notice.projectId,
        worktreeId: notice.worktreeId,
      });
    if (notice.type === 'walkthrough' && notice.activity !== undefined)
      return registry.set(
        walkthroughActivity({
          environmentId: connection.environmentId,
          worktreeId: notice.worktreeId,
          change: notice.change,
        }),
        notice.activity,
      );
    if (notice.type === 'walkthrough' && notice.change === 'conversations')
      registry.set(
        walkthroughActivity({
          environmentId: connection.environmentId,
          worktreeId: notice.worktreeId,
          change: 'conversations',
        }),
        undefined,
      );
    if (notice.type === 'inventory')
      invalidate([
        queryKeys.inventory(connection.environmentId),
        queryKeys.reviewGitSettings(connection.environmentId),
      ]);
    if (notice.type === 'worktree') {
      invalidate([
        queryKeys.worktreeInventory(connection.environmentId),
        ...(notice.change === 'git'
          ? [
              queryKeys.projectPullRequests(
                connection.environmentId,
                notice.projectId,
              ),
            ]
          : []),
      ]);
    }
    if (notice.type === 'project' && notice.change === 'preferences')
      invalidate([
        queryKeys.filePreferences(connection.environmentId, notice.projectId),
      ]);
    invalidate(
      noticeReadKeys(
        connection.environmentId,
        notice,
        HashMap.values(yield* reads.snapshot),
      ),
    );
  });
  const recoverPending = () => {
    for (const operation of operations.state.value.operations.values()) {
      if (operation.receipt && isTerminal(operation.receipt)) continue;
      run(
        Symbol(),
        Effect.gen(function* () {
          const receipt = yield* readGitReceipt(connection, operation).pipe(
            Effect.catchTag('GitActionNotFoundError', (error) =>
              operation.receipt
                ? forgottenGitReceipt(operation)
                : Effect.fail(error),
            ),
            Effect.provideContext(services),
          );
          yield* currentAnswerEffect(connection);
          yield* refresh.refresh(receipt);
          yield* operations.accept(receipt);
        }).pipe(Effect.ignore, Effect.asVoid),
      );
    }
  };
  const live = yield* connection.liveUpdates
    .connect({
      onNotice: (notice) => {
        if (connection.isClosed() || scope.state._tag === 'Closed') return;
        if (notice.type === 'inventory') connection.onStatusChange?.();
        run(
          Symbol(),
          Effect.gen(function* () {
            yield* applyNotice(notice);
            if (
              notice.type === 'git-action' &&
              !connection.isClosed() &&
              scope.state._tag !== 'Closed'
            )
              yield* operations.accept(notice.receipt);
          }).pipe(
            Effect.catchCause(() =>
              Effect.sync(() => {
                if (!connection.isClosed() && scope.state._tag !== 'Closed')
                  recoverPending();
              }),
            ),
            Effect.asVoid,
          ),
        );
      },
      onReady: ({ catchUp }) => {
        if (connection.isClosed() || scope.state._tag === 'Closed') return;
        recoverPending();
        if (catchUp)
          run(
            Symbol(),
            reactivity.invalidate([
              queryKeys.environment(connection.environmentId),
            ]),
          );
      },
      onReconnect: () => {
        if (!connection.isClosed() && scope.state._tag !== 'Closed')
          connection.onStatusChange?.();
      },
      onUnauthorized: () => {
        if (connection.isClosed() || scope.state._tag === 'Closed') return;
        connection.onStatusChange?.();
        if (onUnauthorized) onUnauthorized();
        else
          run(
            Symbol(),
            reactivity.invalidate([
              queryKeys.inventory(connection.environmentId),
            ]),
          );
      },
    })
    .pipe(Effect.provideService(Scope.Scope, scope));
  let sent = '';
  let unwatched: ReadonlySet<string> = new Set();
  const send = Effect.gen(function* () {
    if (connection.isClosed() || scope.state._tag === 'Closed') return;
    const { subscription, ...rest } = liveSubscription(
      operations,
      Option.getOrUndefined(
        AsyncResult.value(registry.get(readInventory(connection))),
      ),
      HashMap.values(yield* reads.snapshot),
    );
    const serialized = JSON.stringify(subscription);
    if (serialized === sent) return;
    sent = serialized;
    live.subscribe(subscription);
    const returned = subscription.worktrees.filter((entry) =>
      unwatched.has(entry.worktreeId),
    );
    unwatched = rest.unwatched;
    if (returned.length > 0)
      yield* reactivity.invalidate(
        returned.map((entry) =>
          queryKeys.review(connection.environmentId, entry),
        ),
      );
  });
  const changed = () => {
    if (!connection.isClosed() && scope.state._tag !== 'Closed')
      run('subscription', Effect.andThen(Effect.yieldNow, send), {
        onlyIfMissing: true,
      });
  };
  yield* Effect.acquireRelease(
    Effect.sync(() => registry.subscribe(readInventory(connection), changed)),
    (unsubscribe) => Effect.sync(unsubscribe),
  ).pipe(Effect.provideService(Scope.Scope, scope));
  yield* Effect.acquireRelease(
    Effect.sync(() => operations.state.subscribe(changed)),
    (unsubscribe) => Effect.sync(() => unsubscribe?.()),
  ).pipe(Effect.provideService(Scope.Scope, scope));
  run(
    Symbol(),
    Stream.runForEach(reads.changes, () => Effect.sync(changed)),
  );
  changed();
});

const liveRuntime = Atom.family((connection: LiveConnection) =>
  connection.atoms((get) =>
    Layer.mergeAll(
      get(inventoryRuntime(connection).layer),
      get(receiptRuntime(connection).layer),
      Layer.effectContext(connection.runtime.contextEffect),
    ),
  ),
);
export const liveQueries = Atom.family(
  ({
    connection,
    onUnauthorized,
  }: {
    connection: LiveConnection;
    onUnauthorized?: () => void;
  }) =>
    liveRuntime(connection)
      .atom(connectLiveSession(connection, onUnauthorized))
      .pipe(Atom.setIdleTTL(0)),
);

export const inactiveLiveQueries = Atom.make(AsyncResult.success(undefined));
