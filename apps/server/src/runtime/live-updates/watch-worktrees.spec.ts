import { describe, expect, it } from '@effect/vitest';
import { Context, Deferred, Duration, Effect, Fiber, Layer, Ref } from 'effect';
import { TestClock } from 'effect/testing';
import { InMemoryWorktreeWatcher } from '../../../spec/fakes/in-memory-worktree-watcher.ts';
import { RecordingInventoryScan } from '../../../spec/fakes/recording-inventory-scan.ts';
import { RecordingWorktreeChanges } from '../../../spec/fakes/recording-worktree-changes.ts';
import { AnnounceWorktreeChangeUseCasePort } from '../../ports/announce-worktree-change-use-case-port.ts';
import { InventoryScan } from '../../ports/inventory-scan.ts';
import { LiveRevision } from '../../ports/live-revision.ts';
import { Logger } from '../../ports/logger.ts';
import { WorktreeWatcher } from '../../ports/worktree-watcher.ts';
import { WatchWorktrees } from './watch-worktrees.ts';

const PROJECT = 'project-a';
const LINGER = Duration.millis(100);
const OTHER_PROJECT = 'project-b';

function wish(worktreeId: string, projectId = PROJECT) {
  return { projectId, worktreeId, paths: [] };
}

const subject = Effect.fn(function* (
  limits: {
    maxConnections: number;
    maxWatchedWorktrees: number;
    eventBuffer?: number;
  } = {
    maxConnections: 4,
    maxWatchedWorktrees: 4,
  },
  onFilesOpened: (
    changed: (paths: readonly string[]) => void,
  ) => Effect.Effect<void> = () => Effect.void,
) {
  const watcher = new InMemoryWorktreeWatcher({
    worktrees: [
      ...['one', 'two', 'three'].map((worktreeId) => ({
        projectId: PROJECT,
        worktreeId,
        root: `/repositories/${worktreeId}`,
        available: true,
        administrativeDirectory:
          worktreeId === 'one' ? '' : `worktrees/${worktreeId}`,
      })),
      {
        projectId: PROJECT,
        worktreeId: 'unplaced',
        root: '/repositories/unplaced',
        available: true,
        administrativeDirectory: undefined,
      },
      {
        projectId: PROJECT,
        worktreeId: 'away',
        root: '/repositories/away',
        available: false,
        administrativeDirectory: undefined,
      },
    ],
    onFilesOpened,
    projects: [
      { projectId: PROJECT, commonDirectory: '/repositories/one/.git' },
    ],
  });
  const events = new RecordingWorktreeChanges();
  const refresh = new RecordingInventoryScan();
  const counter = yield* Ref.make(0);
  const revision = () => Ref.get(counter);
  const context = yield* Layer.build(
    WatchWorktrees.layer({
      ...limits,
      eventBuffer: limits.eventBuffer ?? 256,
      burst: Duration.millis(1),
      linger: LINGER,
    }).pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(LiveRevision, {
            current: revision,
            advance: () => Ref.update(counter, (value) => value + 1),
          }),
          Layer.succeed(AnnounceWorktreeChangeUseCasePort, events),
          Layer.succeed(InventoryScan, refresh),
          Layer.succeed(WorktreeWatcher, watcher),
          Layer.succeed(Logger, { failure: () => undefined }),
        ),
      ),
    ),
  );
  const watches = Context.get(context, WatchWorktrees);
  const open = Effect.fn(function* () {
    const opened = yield* watches.open();
    if (opened.kind !== 'opened') throw new Error('The watch was refused');
    return opened.demand;
  });
  const follow = (projects: string[], worktrees: ReturnType<typeof wish>[]) =>
    Effect.flatMap(open(), (demand) => demand.replace({ projects, worktrees }));
  return { watches, watcher, events, refresh, follow, open, revision };
});

describe('WatchWorktrees', () => {
  it.effect(
    'bounds callback bursts and invalidates every watched target when events overflow',
    () =>
      Effect.gen(function* () {
        const { watcher, follow, events, refresh } = yield* subject({
          maxConnections: 4,
          maxWatchedWorktrees: 4,
          eventBuffer: 1,
        });
        yield* follow([], [wish('one'), wish('two')]);
        watcher.changeFiles('one', ['src/first.ts']);
        watcher.changeFiles('two', ['src/overflowed.ts']);
        watcher.changeRepository(PROJECT);
        yield* TestClock.adjust(0);
        expect(events.all()).toEqual([
          { worktreeId: 'one', change: 'files', paths: [] },
          { worktreeId: 'one', change: 'git' },
          { worktreeId: 'two', change: 'files', paths: [] },
          { worktreeId: 'two', change: 'git' },
        ]);
        expect(refresh.isFresh()).toBe(true);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: ['src/first.ts'],
        });
      }),
  );
  it.effect(
    'shares one watcher and follows the union until each demand releases its paths',
    () =>
      Effect.gen(function* () {
        const { watcher, open } = yield* subject();
        const first = yield* open();
        const second = yield* open();
        yield* first.replace({
          projects: [],
          worktrees: [{ ...wish('one'), paths: ['src/a.ts'] }],
        });
        yield* second.replace({
          projects: [],
          worktrees: [{ ...wish('one'), paths: ['src/b.ts'] }],
        });
        expect(watcher.followed('one')).toEqual(['src/a.ts', 'src/b.ts']);
        yield* first.close();
        expect(watcher.followed('one')).toEqual(['src/b.ts']);
        expect(watcher.watched()).toEqual({
          projects: [PROJECT],
          worktrees: ['one'],
        });
        yield* second.close();
        yield* TestClock.adjust(LINGER);
        expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
      }),
  );

  it.effect(
    'releases demand capacity and every watcher when the connection scope closes',
    () =>
      Effect.gen(function* () {
        const { watches, watcher, open } = yield* subject({
          maxConnections: 1,
          maxWatchedWorktrees: 4,
        });
        yield* Effect.scoped(
          Effect.gen(function* () {
            const demand = yield* open();
            yield* demand.replace({
              projects: [PROJECT],
              worktrees: [wish('one')],
            });
          }),
        );
        yield* TestClock.adjust(LINGER);
        expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
        const next = yield* watches.open();
        expect(next.kind).toBe('opened');
      }),
  );

  it.effect(
    'drains a watch being acquired before shutting down and discards its pending events',
    () =>
      Effect.gen(function* () {
        const entered = yield* Deferred.make<void>();
        const released = yield* Deferred.make<void>();
        const { watches, watcher, open, events } = yield* subject(
          undefined,
          () =>
            Deferred.succeed(entered, undefined).pipe(
              Effect.andThen(Deferred.await(released)),
            ),
        );
        const demand = yield* open();
        const replacing = yield* Effect.forkChild(
          demand.replace({ projects: [], worktrees: [wish('one')] }),
        );
        yield* Deferred.await(entered);
        expect(watcher.watched()).toEqual({
          projects: [PROJECT],
          worktrees: ['one'],
        });
        const closing = yield* Effect.forkChild(watches.close());
        yield* Deferred.succeed(released, undefined);
        yield* Fiber.join(replacing);
        watcher.changeFiles('one', ['src/pending.ts']);
        yield* Fiber.join(closing);
        yield* watches.close();
        yield* TestClock.adjust(50);
        expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
        expect(events.announced('one')).toBeUndefined();
        expect(yield* watches.open()).toEqual({ kind: 'at-capacity' });
      }),
  );

  it.effect(
    'retains file events delivered while the watch is still being opened',
    () =>
      Effect.gen(function* () {
        const { follow, events } = yield* subject(undefined, (changed) =>
          Effect.sync(() => changed(['src/opening.ts'])),
        );
        yield* follow([], [wish('one')]);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: ['src/opening.ts'],
        });
      }),
  );

  it.effect(
    'forgets the paths of a burst when some of its changes have none',
    () =>
      Effect.gen(function* () {
        const { watcher, follow, events } = yield* subject();
        yield* follow([], [wish('one')]);
        watcher.changeFiles('one', ['src/a.ts']);
        watcher.changeFiles('one', []);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: [],
        });
        watcher.changeFiles('one', ['src/a.ts']);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: ['src/a.ts'],
        });
      }),
  );

  it.effect(
    'invalidates files when changed ignore rules alter what the native watcher can see',
    () =>
      Effect.gen(function* () {
        const { watcher, follow, events } = yield* subject();
        yield* follow([], [wish('one')]);
        watcher.changeIgnoreRules('one');
        watcher.changeFiles('one', ['.gitignore']);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: [],
        });
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: [],
        });
      }),
  );
  it.effect(
    'follows the worktrees and projects a client names when they exist',
    () =>
      Effect.gen(function* () {
        const { follow } = yield* subject();
        expect(yield* follow([PROJECT], [wish('one'), wish('gone')])).toEqual({
          projects: [PROJECT],
          worktrees: [{ projectId: PROJECT, worktreeId: 'one' }],
        });
      }),
  );

  it.effect(
    'does not follow a worktree the catalog knows but cannot reach',
    () =>
      Effect.gen(function* () {
        const { follow } = yield* subject();
        const targets = yield* follow([], [wish('away'), wish('one')]);
        expect(targets.worktrees).toEqual([
          { projectId: PROJECT, worktreeId: 'one' },
        ]);
      }),
  );

  it.effect(
    'refuses a worktree named under a project it does not belong to',
    () =>
      Effect.gen(function* () {
        const { follow } = yield* subject();
        const targets = yield* follow([], [wish('one', OTHER_PROJECT)]);
        expect(targets.worktrees).toEqual([]);
        expect(yield* follow([], [wish('one')])).toEqual({
          projects: [PROJECT],
          worktrees: [{ projectId: PROJECT, worktreeId: 'one' }],
        });
      }),
  );

  it.effect('watches no more worktrees than its limit across clients', () =>
    Effect.gen(function* () {
      const { follow } = yield* subject({
        maxConnections: 4,
        maxWatchedWorktrees: 2,
      });
      yield* follow([], [wish('one')]);
      const targets = yield* follow([], [wish('two'), wish('three')]);
      expect(targets.worktrees).toEqual([
        { projectId: PROJECT, worktreeId: 'two' },
      ]);
    }),
  );

  it.effect('refuses a client beyond the connection limit', () =>
    Effect.gen(function* () {
      const { watches } = yield* subject({
        maxConnections: 1,
        maxWatchedWorktrees: 4,
      });
      yield* watches.open();
      expect(yield* watches.open()).toEqual({ kind: 'at-capacity' });
    }),
  );

  it.effect(
    'announces a burst of file changes once, with every path of the burst',
    () =>
      Effect.gen(function* () {
        const { follow, watcher, events } = yield* subject();
        yield* follow([], [wish('one')]);
        watcher.changeFiles('one', ['src/a.ts']);
        watcher.changeFiles('one', ['src/b.ts']);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: ['src/a.ts', 'src/b.ts'],
        });
      }),
  );

  it.effect(
    'announces a repository change to every watched worktree of the project and refreshes the inventory',
    () =>
      Effect.gen(function* () {
        const { follow, watcher, events, refresh } = yield* subject();
        yield* follow([PROJECT], [wish('one'), wish('two')]);
        watcher.changeRepository(PROJECT);
        yield* TestClock.adjust(1);
        expect([events.announced('one'), events.announced('two')]).toEqual([
          { worktreeId: 'one', change: 'git' },
          { worktreeId: 'two', change: 'git' },
        ]);
        expect(refresh.isFresh()).toBe(true);
      }),
  );

  it.effect(
    'announces a change inside one checkout only to that checkout and leaves the inventory and ignore rules alone',
    () =>
      Effect.gen(function* () {
        const { follow, watcher, events, refresh } = yield* subject({
          maxConnections: 4,
          maxWatchedWorktrees: 8,
        });
        yield* follow(
          [PROJECT],
          [wish('one'), wish('two'), wish('three'), wish('unplaced')],
        );
        watcher.changeIgnoreRules('two');
        watcher.changeRepository(PROJECT, {
          checkouts: new Set(['worktrees/two']),
          inventory: false,
          ignoreRules: false,
        });
        yield* TestClock.adjust(1);
        expect(events.all()).toEqual([
          { worktreeId: 'two', change: 'git' },
          { worktreeId: 'unplaced', change: 'git' },
        ]);
        expect(refresh.isFresh()).toBe(false);
      }),
  );

  it.effect(
    'combines a burst of checkout changes into one announcement per touched checkout',
    () =>
      Effect.gen(function* () {
        const { follow, watcher, events, refresh } = yield* subject();
        yield* follow([PROJECT], [wish('one'), wish('two'), wish('three')]);
        watcher.changeRepository(PROJECT, {
          checkouts: new Set(['']),
          inventory: false,
          ignoreRules: false,
        });
        watcher.changeRepository(PROJECT, {
          checkouts: new Set(['worktrees/three']),
          inventory: true,
          ignoreRules: false,
        });
        yield* TestClock.adjust(1);
        expect(events.all()).toEqual([
          { worktreeId: 'one', change: 'git' },
          { worktreeId: 'three', change: 'git' },
        ]);
        expect(refresh.isFresh()).toBe(true);
      }),
  );

  it.effect(
    'rereads the ignore rules of watched worktrees when shared settings change',
    () =>
      Effect.gen(function* () {
        const { follow, watcher, events } = yield* subject();
        yield* follow([PROJECT], [wish('two')]);
        watcher.changeIgnoreRules('two');
        watcher.changeRepository(PROJECT, {
          checkouts: 'every',
          inventory: false,
          ignoreRules: true,
        });
        yield* TestClock.adjust(1);
        expect(events.all()).toEqual([{ worktreeId: 'two', change: 'git' }]);
        yield* TestClock.adjust(1);
        expect(events.all()).toEqual([
          { worktreeId: 'two', change: 'git' },
          { worktreeId: 'two', change: 'files', paths: [] },
        ]);
      }),
  );

  it.effect('stops watching a worktree once no client names it', () =>
    Effect.gen(function* () {
      const { watcher, open } = yield* subject();
      const demand = yield* open();
      yield* demand.replace({ projects: [PROJECT], worktrees: [wish('one')] });
      yield* demand.replace({ projects: [], worktrees: [] });
      yield* TestClock.adjust(LINGER);
      expect(watcher.watched()).toEqual({ worktrees: [], projects: [] });
    }),
  );

  it.effect(
    'advances the live revision when it starts watching, and not when a client names what it already watches',
    () =>
      Effect.gen(function* () {
        const { open, revision, watcher } = yield* subject();
        const first = yield* open();
        const second = yield* open();
        yield* first.replace({ projects: [], worktrees: [wish('one')] });
        const started = yield* revision();
        expect(started).toBe(2);
        yield* second.replace({
          projects: [PROJECT],
          worktrees: [wish('one')],
        });
        expect(yield* revision()).toBe(started);
        yield* second.replace({
          projects: [PROJECT],
          worktrees: [{ ...wish('one'), paths: ['src/covered.ts'] }],
        });
        expect(yield* revision()).toBe(started);
        watcher.answerFollows('one', 'grown');
        yield* second.replace({
          projects: [PROJECT],
          worktrees: [{ ...wish('one'), paths: ['node_modules/pkg'] }],
        });
        expect(yield* revision()).toBe(started + 1);
        watcher.answerFollows('one', 'unchanged');
        yield* second.replace({
          projects: [PROJECT],
          worktrees: [{ ...wish('one'), paths: ['node_modules/pkg'] }],
        });
        yield* first.replace({ projects: [], worktrees: [wish('two')] });
        expect(yield* revision()).toBe(started + 2);
      }),
  );

  it.effect(
    'keeps watching for a moment after the last client leaves, so a reload misses no change and starts nothing',
    () =>
      Effect.gen(function* () {
        const { open, watcher, events, revision } = yield* subject();
        const before = yield* open();
        yield* before.replace({
          projects: [PROJECT],
          worktrees: [{ ...wish('one'), paths: ['node_modules/pkg'] }],
        });
        yield* before.close();
        const left = yield* revision();
        yield* TestClock.adjust(Duration.millis(50));
        expect(watcher.watched()).toEqual({
          projects: [PROJECT],
          worktrees: ['one'],
        });
        expect(watcher.followed('one')).toEqual(['node_modules/pkg']);
        watcher.changeFiles('one', ['src/during-reload.ts']);
        yield* TestClock.adjust(1);
        expect(events.announced('one')).toEqual({
          worktreeId: 'one',
          change: 'files',
          paths: ['src/during-reload.ts'],
        });
        const after = yield* open();
        yield* after.replace({
          projects: [PROJECT],
          worktrees: [{ ...wish('one'), paths: ['node_modules/pkg'] }],
        });
        expect(yield* revision()).toBe(left);
        yield* TestClock.adjust(LINGER);
        expect(watcher.watched()).toEqual({
          projects: [PROJECT],
          worktrees: ['one'],
        });
        yield* after.close();
        yield* TestClock.adjust(LINGER);
        expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
      }),
  );

  it.effect('gives a lingering watch up to a worktree a client names', () =>
    Effect.gen(function* () {
      const { open, follow, watcher } = yield* subject({
        maxConnections: 4,
        maxWatchedWorktrees: 1,
      });
      const before = yield* open();
      yield* before.replace({ projects: [], worktrees: [wish('one')] });
      yield* before.close();
      const targets = yield* follow([], [wish('two')]);
      expect(targets.worktrees).toEqual([
        { projectId: PROJECT, worktreeId: 'two' },
      ]);
      expect(watcher.watched().worktrees).toEqual(['two']);
    }),
  );

  it.effect('stops at once for a worktree Porcelain no longer lists', () =>
    Effect.gen(function* () {
      const { open, watcher } = yield* subject();
      const demand = yield* open();
      yield* demand.replace({ projects: [], worktrees: [wish('one')] });
      watcher.unlist('one');
      yield* demand.replace({ projects: [PROJECT], worktrees: [] });
      expect(watcher.watched().worktrees).toEqual([]);
    }),
  );
  it.effect('stops lingering watches when it closes', () =>
    Effect.gen(function* () {
      const { open, watches, watcher } = yield* subject();
      const demand = yield* open();
      yield* demand.replace({ projects: [PROJECT], worktrees: [wish('one')] });
      yield* demand.close();
      yield* watches.close();
      expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
      yield* TestClock.adjust(LINGER);
      expect(watcher.watched()).toEqual({ projects: [], worktrees: [] });
    }),
  );
});
