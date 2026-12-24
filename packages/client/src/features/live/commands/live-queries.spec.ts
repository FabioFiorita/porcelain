import { liveSessionState } from '../store.ts';
import { readClientAtom } from '../../../../spec/kit/client-fixture.ts';
import { passingTime } from '../../../../spec/kit/atom-clock.ts';
import { operationStoreFixture } from '../../../../spec/kit/operation-store.ts';

import { AtomRegistry, Reactivity } from 'effect/reactivity';
import { readFilePreferences, readInventory } from '@porcelain/client/projects';
import { readDirectory, readTextFile } from '@porcelain/client/files';
import { readChanges } from '../../changes/queries/changes.ts';
import { readProjectPullRequests } from '../../projects/queries/pull-requests.ts';
import { readChangeCount } from '../../changes/queries/change-count.ts';
import {
  answerActivity,
  walkthroughActivity,
} from '@porcelain/client/walkthroughs';
import { Equal, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import {
  createWorktreeConnection,
  queryKeys,
  type Transport,
} from '@porcelain/client/transport';
import { OperationStore, operationKey } from '@porcelain/client/git-actions';
import type { RunGitActionRequest } from '@porcelain/contracts/git-actions';
import type { LiveSubscription, LiveUpdatePort } from '../ports/live-update.ts';
import { liveQueries } from './live-queries.ts';
import { CHANGE_COUNT_GATHER_MS } from '../../../config/limits.ts';

const environmentId = '44444444-4444-4444-8444-444444444444';
const projectId = '11111111-1111-4111-8111-111111111111';
const requestId = '22222222-2222-4222-8222-222222222222';
const request: RunGitActionRequest = {
  requestId,
  input: {
    action: 'fetch',
    remoteName: 'origin',
    sourceRef: 'refs/heads/main',
  },
  expected: {
    headOid: undefined,
    branch: undefined,
    inProgress: undefined,
    mergeHeadOid: undefined,
  },
};

async function setup(
  transport?: Transport,
  onSubscription?: (subscription: LiveSubscription) => void,
  onStatusChange?: () => void,
) {
  const { store: operations } = operationStoreFixture();
  const lifetime = createWorktreeConnection(
    {
      environmentId,
      transport:
        transport ??
        (() =>
          Promise.resolve(
            Response.json({
              environmentId,
              environment: { name: 'Live', custom: false },
              projects: [],
            }),
          )),
      timeoutMs: 1000,
    },
    undefined,
    Layer.merge(
      Layer.succeed(OperationStore, operations),
      Layer.succeed(
        SecureRandom.SecureRandom,
        SecureRandom.make((size) => new Uint8Array(size)),
      ),
    ),
  );
  const registry = AtomRegistry.make();
  const sent: LiveSubscription[] = [];
  const subscribed = Promise.withResolvers<void>();
  const stopped = Promise.withResolvers<void>();
  let live: Parameters<LiveUpdatePort['connect']>[0] | undefined;
  const liveUpdates: LiveUpdatePort = {
    state: liveSessionState(),
    retry: () => undefined,
    observeRevision: () => undefined,
    connect: Effect.fn(function* (options) {
      live = options;
      yield* Effect.addFinalizer(() => Effect.sync(() => stopped.resolve()));
      return {
        subscribe: (value) => {
          sent.push(value);
          onSubscription?.(value);
          subscribed.resolve();
        },
      };
    }),
  };
  const connection = Equal.byReference({
    ...lifetime.connection,
    operations,
    liveUpdates,
    ...(onStatusChange ? { onStatusChange } : {}),
  });
  const owner = liveQueries({ connection, onUnauthorized: () => {} });
  const unmount = registry.mount(owner);
  const close = async () => {
    unmount();
    await stopped.promise;
  };
  await Effect.runPromise(AtomRegistry.getResult(registry, owner));
  return {
    ...lifetime,
    connection,
    registry,
    operations,
    sent,
    subscribed: subscribed.promise,
    live: () => live,
    stopped: stopped.promise,
    close,
    cleanup: async () => {
      await close();
      registry.dispose();
      await lifetime.close();
    },
  };
}

it('keeps pending operations subscribed within the server limit and retains their active paths', async () => {
  const background = Array.from({ length: 32 }, (_, index) => ({
    id: `f${index.toString(16).padStart(31, '0')}`,
    path: `/retained/${index}`,
    main: false,
    available: true,
    branch: null,
    status: null,
  }));
  const capped = Promise.withResolvers<void>();
  const subject = await setup(
    (path) => {
      if (path.endsWith('/inventory'))
        return Promise.resolve(
          Response.json({
            environmentId,
            environment: { name: 'Live', custom: false },
            projects: [
              {
                id: projectId,
                name: 'Background reviews',
                available: true,
                worktrees: background,
              },
            ],
          }),
        );
      const url = new URL(path, 'http://localhost');
      return Promise.resolve(
        Response.json({
          worktreeId: path.split('/')[3],
          path: url.searchParams.get('path'),
          encoding: 'utf-8',
          byteLength: 4,
          text: 'Read',
        }),
      );
    },
    (subscription) => {
      if (
        subscription.worktrees.length === 32 &&
        subscription.worktrees[0]?.paths.includes('file-32.ts')
      )
        capped.resolve();
    },
  );
  const unsubscribe: (() => void)[] = [];
  const pendingTree = '00000000000000000000000000000020';
  try {
    await readClientAtom(subject.registry, readInventory(subject.connection));
    for (let index = 0; index < 33; index += 1) {
      const worktreeId = index.toString(16).padStart(32, '0');
      const query = readTextFile({
        connection: subject.connection,
        scope: { projectId, worktreeId },
        path: `file-${index}.ts`,
      });
      unsubscribe.push(subject.registry.mount(query));
    }
    const scope = { projectId, worktreeId: pendingTree };
    await Effect.runPromise(
      subject.operations.set(operationKey(scope, 'fetch'), {
        ...scope,
        requestId,
        request,
      }),
    );
    await capped.promise;
    expect(subject.sent.at(-1)?.worktrees).toHaveLength(32);
    expect(
      subject.sent
        .at(-1)
        ?.worktrees.some((entry) => entry.worktreeId.startsWith('f')),
    ).toBe(false);
    expect(subject.sent.at(-1)?.worktrees[0]).toEqual({
      ...scope,
      paths: ['file-32.ts'],
    });
    expect(
      subject.sent
        .at(-1)
        ?.worktrees.some(
          (entry) => entry.worktreeId === '0000000000000000000000000000001f',
        ),
    ).toBe(false);
  } finally {
    for (const stop of unsubscribe) stop();
    await subject.cleanup();
  }
});

it('watches the open worktree before rows of a long list, and reads a row again once it is watched after being left out', async () => {
  const rows = Array.from({ length: 33 }, (_, index) => ({
    projectId,
    worktreeId: index.toString(16).padStart(32, '0'),
  }));
  const last = rows.at(-1);
  const displaced = rows.at(-2);
  if (!last || !displaced) throw new Error('The list needs rows');
  const counted: string[] = [];
  const subject = await setup((path) => {
    if (path.endsWith('/inventory'))
      return Promise.resolve(
        Response.json({
          environmentId,
          environment: { name: 'Live', custom: false },
          projects: [],
        }),
      );
    if (path.startsWith('/api/change-counts'))
      counted.push(
        ...(new URL(path, 'http://porcelain.invalid').searchParams
          .get('worktreeIds')
          ?.split(',') ?? []),
      );
    return Promise.resolve(Response.json({}, { status: 503 }));
  });
  const watched = () =>
    subject.sent.at(-1)?.worktrees.map((entry) => entry.worktreeId) ?? [];
  const stops: (() => void)[] = [];
  try {
    for (const scope of rows)
      stops.push(
        subject.registry.mount(
          readChangeCount({ connection: subject.connection, scope }),
        ),
      );
    await expect.poll(watched).toHaveLength(32);
    expect(watched()).not.toContain(last.worktreeId);
    const close = subject.registry.mount(
      readTextFile({
        connection: subject.connection,
        scope: last,
        path: 'open.ts',
      }),
    );
    await expect.poll(() => watched()[0]).toBe(last.worktreeId);
    expect(watched()).not.toContain(displaced.worktreeId);
    const before = counted.filter((id) => id === displaced.worktreeId);
    close();
    await expect.poll(watched).toContain(displaced.worktreeId);
    await expect
      .poll(() => counted.filter((id) => id === displaced.worktreeId))
      .toHaveLength(before.length + 1);
  } finally {
    for (const stop of stops) stop();
    await subject.cleanup();
  }
});

it('settles a running action the restarted server no longer knows on a clean first connection, and keeps one it never confirmed', async () => {
  const subject = await setup((path) =>
    Promise.resolve(
      path.includes('/git/receipts/')
        ? Response.json(
            {
              statusCode: 404,
              error: 'Not Found',
              message: 'Git action receipt not found',
            },
            { status: 404 },
          )
        : Response.json({
            environmentId,
            environment: { name: 'Live', custom: false },
            projects: [],
          }),
    ),
  );
  const scope = { projectId, worktreeId: 'a'.repeat(32) };
  const running = operationKey(scope, 'fetch');
  const unanswered = operationKey(scope, 'pull');
  const settled = Promise.withResolvers<void>();
  try {
    await Effect.runPromise(
      subject.operations.set(unanswered, {
        ...scope,
        requestId: '22222222-2222-4222-8222-222222222222',
        request,
      }),
    );
    await Effect.runPromise(
      subject.operations.set(running, {
        ...scope,
        requestId,
        request,
        receipt: {
          ...scope,
          requestId,
          action: 'fetch',
          state: 'running',
          progress: [],
          acceptedAt: '2026-10-05T05:00:00.000Z',
        },
      }),
    );
    subject.operations.state.subscribe(({ operations }) => {
      if (operations.get(running)?.receipt?.state === 'interrupted')
        settled.resolve();
    });
    subject.live()?.onReady({ catchUp: false });
    await settled.promise;
    expect(
      subject.operations.state.value.operations.get(unanswered)?.receipt,
    ).toBeUndefined();
  } finally {
    await subject.cleanup();
  }
});

it.each([
  [false, 0],
  [true, 1],
] as const)(
  'a ready connection asked to catch up %s refreshes connected reads %s times',
  async (catchUp, expected) => {
    const subject = await setup();
    const reactivity = subject.connection.runtime.runSync(
      Reactivity.Reactivity,
    );
    const inventoryRefreshed = Promise.withResolvers<void>();
    let refreshes = 0;
    const unregister = [
      reactivity.registerUnsafe([queryKeys.environment(environmentId)], () => {
        refreshes += 1;
      }),
      reactivity.registerUnsafe([queryKeys.inventory(environmentId)], () =>
        inventoryRefreshed.resolve(),
      ),
    ];
    try {
      subject.live()?.onReady({ catchUp });
      subject.live()?.onNotice({ type: 'inventory' });
      await inventoryRefreshed.promise;
      expect(refreshes).toBe(expected);
    } finally {
      for (const stop of unregister) stop();
      await subject.cleanup();
    }
  },
);

it('releases queued subscription work when its native scope closes', async () => {
  const subject = await setup();
  try {
    await subject.close();
    expect(subject.sent).toEqual([{ projects: [], worktrees: [] }]);
    await Effect.runPromise(
      subject.operations.set(
        operationKey(
          { projectId, worktreeId: '0123456789abcdef0123456789abcdef' },
          'fetch',
        ),
        {
          projectId,
          worktreeId: '0123456789abcdef0123456789abcdef',
          requestId,
          request,
        },
      ),
    );
    await subject.stopped;
    expect(subject.sent).toEqual([{ projects: [], worktrees: [] }]);
  } finally {
    await subject.cleanup();
  }
});

it('ignores late notices and reconnect callbacks after closing the live session', async () => {
  const subject = await setup();
  let refreshes = 0;
  const unregister = subject.connection.runtime
    .runSync(Reactivity.Reactivity)
    .registerUnsafe([queryKeys.inventory(environmentId)], () => {
      refreshes += 1;
    });
  try {
    await subject.close();
    expect(subject.sent).toEqual([{ projects: [], worktrees: [] }]);
    subject.live()?.onNotice({ type: 'inventory' });
    subject.live()?.onReconnect();
    await Promise.resolve();
    expect(refreshes).toBe(0);
    expect(subject.sent).toEqual([{ projects: [], worktrees: [] }]);
  } finally {
    unregister();
    await subject.cleanup();
  }
});

it('a file notice invalidates only the connected environment', async () => {
  const subject = await setup();
  let inventoryRefreshes = 0;
  const unregister = subject.connection.runtime
    .runSync(Reactivity.Reactivity)
    .registerUnsafe([queryKeys.inventory(environmentId)], () => {
      inventoryRefreshes += 1;
    });
  const scope = { projectId, worktreeId: '00000000000000000000000000000001' };
  const current = queryKeys.reviewSurface(environmentId, scope, ['text']);
  const other = queryKeys.reviewSurface('other', scope, ['text']);
  let currentRefreshes = 0;
  let otherRefreshes = 0;
  const reactivity = subject.connection.runtime.runSync(Reactivity.Reactivity);
  const stopCurrent = reactivity.registerUnsafe([current], () => {
    currentRefreshes++;
  });
  const stopOther = reactivity.registerUnsafe([other], () => {
    otherRefreshes++;
  });
  try {
    subject.live()?.onNotice({ type: 'worktree', ...scope, change: 'files' });
    await Promise.resolve();
    expect(inventoryRefreshes).toBe(0);
    expect(currentRefreshes).toBe(1);
    expect(otherRefreshes).toBe(0);
  } finally {
    unregister();
    stopCurrent();
    stopOther();
    await subject.cleanup();
  }
});

it('a writer activity notice shows the step without rereading the walkthrough', async () => {
  const subject = await setup();
  const scope = { projectId, worktreeId: '00000000000000000000000000000001' };
  const reactivity = subject.connection.runtime.runSync(Reactivity.Reactivity);
  let walkthroughReads = 0;
  const stop = reactivity.registerUnsafe(
    [queryKeys.reviewSurface(environmentId, scope, ['walkthrough'])],
    () => {
      walkthroughReads += 1;
    },
  );
  const activity = walkthroughActivity({
    environmentId,
    worktreeId: scope.worktreeId,
    change: 'run',
  });
  try {
    const step = {
      runId: 'run',
      at: '2026-12-05T12:00:00Z',
      message: 'Reading notes.md',
    };
    subject.live()?.onNotice({
      type: 'walkthrough',
      change: 'run',
      ...scope,
      activity: step,
    });
    await Promise.resolve();
    expect(subject.registry.get(activity)).toEqual(step);
    expect(walkthroughReads).toBe(0);
    subject.live()?.onNotice({ type: 'walkthrough', change: 'run', ...scope });
    await Promise.resolve();
    expect(walkthroughReads).toBe(1);
    const answering = answerActivity({
      environmentId,
      worktreeId: scope.worktreeId,
      messageId: 'question',
    });
    const conversations = {
      type: 'walkthrough',
      change: 'conversations',
      ...scope,
    } as const;
    subject.live()?.onNotice({
      ...conversations,
      activity: { ...step, messageId: 'question' },
    });
    await Promise.resolve();
    expect(subject.registry.get(answering)).toBe('Reading notes.md');
    subject.live()?.onNotice(conversations);
    await Promise.resolve();
    expect(subject.registry.get(answering)).toBeUndefined();
  } finally {
    stop();
    await subject.cleanup();
  }
});

it('an inventory notice rechecks the computer’s status', async () => {
  let rechecks = 0;
  const subject = await setup(undefined, undefined, () => {
    rechecks += 1;
  });
  try {
    expect(rechecks).toBe(0);
    subject.live()?.onNotice({ type: 'inventory' });
    expect(rechecks).toBe(1);
  } finally {
    await subject.cleanup();
  }
});

it('inventory updates change the live project subscription', async () => {
  const initial = Promise.withResolvers<void>();
  const refreshed = Promise.withResolvers<void>();
  const another = '33333333-3333-4333-8333-333333333333';
  let reads = 0;
  const subject = await setup(
    () => {
      reads += 1;
      return Promise.resolve(
        Response.json({
          environmentId,
          environment: { name: 'Live', custom: false },
          projects: (reads === 1 ? [projectId] : [projectId, another]).map(
            (id) => ({
              id,
              name: id === projectId ? 'First' : 'Second',
              available: true,
              worktrees: [],
            }),
          ),
        }),
      );
    },
    (subscription) => {
      if (subscription.projects.length === 1) initial.resolve();
      if (subscription.projects.length === 2) refreshed.resolve();
    },
  );
  try {
    await initial.promise;
    expect(subject.sent.at(-1)?.projects).toEqual([projectId]);
    subject.live()?.onNotice({ type: 'inventory' });
    await refreshed.promise;
    expect(subject.sent.at(-1)?.projects).toEqual([projectId, another]);
    expect(reads).toBe(2);
  } finally {
    await subject.cleanup();
  }
});

it('a project preference notice refreshes its preferences while leaving inventory untouched', async () => {
  let preferences = 0;
  let inventories = 0;
  const subject = await setup((path) => {
    if (path.endsWith('/file-preferences')) {
      preferences += 1;
      return Promise.resolve(
        Response.json({
          preferences: [
            { path: 'README.md', hidden: preferences > 1, pinned: false },
          ],
        }),
      );
    }
    inventories += 1;
    return Promise.resolve(
      Response.json({
        environmentId,
        environment: { name: 'Live', custom: false },
        projects: [],
      }),
    );
  });
  const state = readFilePreferences({
    connection: subject.connection,
    projectId,
  });
  const stop = subject.registry.mount(state);
  const read = () =>
    Effect.runPromise(
      AtomRegistry.getResult(subject.registry, state, {
        suspendOnWaiting: true,
      }),
    );
  try {
    await subject.subscribed;
    expect((await read()).preferences[0]?.hidden).toBe(false);
    subject
      .live()
      ?.onNotice({ type: 'project', projectId, change: 'preferences' });
    await expect
      .poll(async () => (await read()).preferences[0]?.hidden)
      .toBe(true);
    expect(preferences).toBe(2);
    expect(inventories).toBe(1);
  } finally {
    stop();
    await subject.cleanup();
  }
});

it('native file reads catch up when ready, refresh from notices and release their watches on unmount', async () => {
  const worktreeId = '0123456789abcdef0123456789abcdef';
  const followed = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  let watched = false;
  let reads = 0;
  let contents = 'First';
  const subject = await setup(
    (path) => {
      if (path.endsWith('/text?path=README.md')) {
        reads += 1;
        return Promise.resolve(
          Response.json({
            worktreeId,
            path: 'README.md',
            encoding: 'utf-8',
            byteLength: contents.length,
            text: contents,
          }),
        );
      }
      return Promise.resolve(
        Response.json({
          environmentId,
          environment: { name: 'Live', custom: false },
          projects: [],
        }),
      );
    },
    (subscription) => {
      if (
        subscription.worktrees.some(
          (entry) =>
            entry.worktreeId === worktreeId &&
            entry.paths.includes('README.md'),
        )
      ) {
        watched = true;
        followed.resolve();
      } else if (watched && subscription.worktrees.length === 0)
        released.resolve();
    },
  );
  const state = readTextFile({
    connection: subject.connection,
    scope: { projectId, worktreeId },
    path: 'README.md',
  });
  const stop = subject.registry.mount(state);
  const read = () =>
    Effect.runPromise(
      AtomRegistry.getResult(subject.registry, state, {
        suspendOnWaiting: true,
      }),
    );
  try {
    await followed.promise;
    expect(await read()).toMatchObject({ text: 'First' });
    contents = 'After connection';
    subject.live()?.onReady({ catchUp: true });
    expect(await read()).toMatchObject({ text: 'After connection' });
    contents = 'After';
    subject
      .live()
      ?.onNotice({ type: 'worktree', projectId, worktreeId, change: 'files' });
    await expect.poll(read).toMatchObject({ text: 'After' });
    expect(reads).toBe(3);
    contents = 'Later';
    subject.live()?.onNotice({ type: 'subscribed', revision: 0 });
    expect(await read()).toMatchObject({ text: 'After' });
    expect(reads).toBe(3);
    stop();
    await released.promise;
    expect(subject.sent.at(-1)?.worktrees).toEqual([]);
  } finally {
    stop();
    await subject.cleanup();
  }
});

it('finishes slow directory and text reads amid live edits, then catches up once', async () => {
  const worktreeId = '0123456789abcdef0123456789abcdef';
  const scope = { projectId, worktreeId };
  const directory = { worktreeId, path: 'notes', entries: [] };
  const text = {
    worktreeId,
    path: 'notes/open.txt',
    encoding: 'utf-8',
    byteLength: 6,
    text: 'Before',
  };
  const firstReplies = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const signals: AbortSignal[] = [];
  let fresh = false;
  const subject = await setup(async (path, init) => {
    const endpoint = path.split('?')[0];
    const readingDirectory = endpoint?.endsWith('/directory');
    if (!readingDirectory && !endpoint?.endsWith('/text'))
      return Response.json({
        environmentId,
        environment: { name: 'Live', custom: false },
        projects: [],
      });
    signals.push(init!.signal!);
    if (signals.length === 2) firstReplies.resolve();
    const answer = readingDirectory
      ? {
          ...directory,
          entries: fresh ? [{ name: 'new.txt', kind: 'file' }] : [],
        }
      : { ...text, text: fresh ? 'Edited' : 'Before' };
    await release.promise;
    return Response.json(answer);
  });
  const folder = readDirectory({
    connection: subject.connection,
    scope,
    path: 'notes',
  });
  const file = readTextFile({
    connection: subject.connection,
    scope,
    path: 'notes/open.txt',
  });
  const stop = [subject.registry.mount(folder), subject.registry.mount(file)];
  try {
    const firstFolder = readClientAtom(subject.registry, folder);
    const firstFile = readClientAtom(subject.registry, file);
    await firstReplies.promise;
    fresh = true;
    for (let edit = 0; edit < 4; edit += 1)
      subject.live()?.onNotice({ type: 'worktree', ...scope, change: 'files' });
    expect(signals.map((signal) => signal.aborted)).toEqual([false, false]);
    release.resolve();

    await expect(firstFolder).resolves.toEqual(directory);
    await expect(firstFile).resolves.toMatchObject({ text: 'Before' });
    await expect
      .poll(() => subject.registry.get(folder))
      .toMatchObject({
        _tag: 'Success',
        waiting: false,
        value: { entries: [{ name: 'new.txt', kind: 'file' }] },
      });
    await expect
      .poll(() => subject.registry.get(file))
      .toMatchObject({
        _tag: 'Success',
        waiting: false,
        value: { text: 'Edited' },
      });
    expect(signals).toHaveLength(4);
  } finally {
    release.resolve();
    for (const dispose of stop) dispose();
    await subject.cleanup();
  }
});

it('a Git change in many worktrees keeps a first answer on its way and leaves room beside the lists', async () => {
  const projects = [1, 2, 3].map(
    (n) => `${n}1111111-1111-4111-8111-111111111111`,
  );
  const scope = { projectId, worktreeId: '0123456789abcdef0123456789abcdef' };
  const asked = Promise.withResolvers<AbortSignal>();
  const answer = Promise.withResolvers<void>();
  const lists = Promise.withResolvers<void>();
  let changeReads = 0;
  let listReads = 0;
  const subject = await setup(async (path, init) => {
    if (path.endsWith('/changes')) {
      changeReads += 1;
      if (init?.signal) asked.resolve(init.signal);
      await answer.promise;
      return Response.json({
        environmentId,
        worktreeId: scope.worktreeId,
        statusToken: `${changeReads}`.repeat(64),
        headOid: null,
        inProgress: null,
        mergeHeadOid: null,
        branch: null,
        changes: [],
      });
    }
    if (path.endsWith('/pull-requests')) {
      listReads += 1;
      if (listReads > projects.length) await lists.promise;
      return Response.json({ kind: 'unavailable', reason: 'offline' });
    }
    return Response.json({
      environmentId,
      environment: { name: 'Live', custom: false },
      projects: [],
    });
  });
  const pulls = projects.map((id) =>
    readProjectPullRequests({ connection: subject.connection, projectId: id }),
  );
  const changes = readChanges({ connection: subject.connection, scope });
  const stop = pulls.map((list) => subject.registry.mount(list));
  try {
    for (const list of pulls) await readClientAtom(subject.registry, list);
    stop.push(subject.registry.mount(changes));
    const first = await asked.promise;
    for (const id of projects)
      for (const worktree of ['a', 'b'])
        subject.live()?.onNotice({
          type: 'worktree',
          projectId: id,
          worktreeId: worktree.repeat(32),
          change: 'git',
        });
    subject.live()?.onNotice({ type: 'worktree', ...scope, change: 'git' });
    await expect.poll(() => listReads).toBe(projects.length + 1);
    expect(first.aborted).toBe(false);
    const settled = Effect.runPromise(
      AtomRegistry.getResult(subject.registry, changes, {
        suspendOnWaiting: true,
      }),
    );
    answer.resolve();
    await expect(settled).resolves.toMatchObject({
      statusToken: '2'.repeat(64),
    });
    await expect
      .poll(() => subject.registry.get(changes))
      .toMatchObject({
        waiting: false,
        value: { statusToken: '2'.repeat(64) },
      });
    expect(listReads).toBe(projects.length + 1);
    lists.resolve();
    await expect.poll(() => listReads).toBe(projects.length * 2);
  } finally {
    answer.resolve();
    lists.resolve();
    for (const dispose of stop) dispose();
    await subject.cleanup();
  }
});

it('starts a first read again when the connection comes back', async () => {
  const scope = { projectId, worktreeId: '0123456789abcdef0123456789abcdef' };
  const signals: (AbortSignal | null | undefined)[] = [];
  const answer = Promise.withResolvers<Response>();
  const subject = await setup((path, init) => {
    if (!path.endsWith('/changes'))
      return Promise.resolve(Response.json({}, { status: 503 }));
    signals.push(init?.signal);
    return answer.promise;
  });
  const stop = subject.registry.mount(
    readChanges({ connection: subject.connection, scope }),
  );
  try {
    await expect.poll(() => signals.length).toBe(1);
    subject.live()?.onReady({ catchUp: true });
    await expect.poll(() => signals.length).toBe(2);
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, false]);
  } finally {
    answer.resolve(Response.json({}, { status: 503 }));
    stop();
    await subject.cleanup();
  }
});

it('leaves one change count waiting after many edits, not one for each', async () => {
  const scope = { projectId, worktreeId: '0123456789abcdef0123456789abcdef' };
  const held = Promise.withResolvers<void>();
  let asked = 0;
  const subject = await setup(async (path) => {
    if (!path.startsWith('/api/change-counts'))
      return Response.json({}, { status: 503 });
    asked += 1;
    const changedFiles = asked;
    if (asked > 1) await held.promise;
    return Response.json({
      environmentId,
      counts: [{ worktreeId: scope.worktreeId, changedFiles }],
    });
  });
  const count = readChangeCount({ connection: subject.connection, scope });
  const stop = subject.registry.mount(count);
  try {
    await expect
      .poll(() => subject.registry.get(count))
      .toMatchObject({ waiting: false, value: 1 });
    await passingTime(async (advance) => {
      for (let edit = 0; edit < 6; edit += 1) {
        subject.live()?.onNotice({
          type: 'worktree',
          ...scope,
          change: 'files',
        });
        await advance(3 * CHANGE_COUNT_GATHER_MS);
      }
    });
    held.resolve();
    await expect
      .poll(() => subject.registry.get(count))
      .toMatchObject({ waiting: false, value: 3 });
    expect(asked).toBe(3);
  } finally {
    held.resolve();
    stop();
    await subject.cleanup();
  }
});

it('reads again only the open files a change names, and every one when it names none', async () => {
  const worktreeId = '0123456789abcdef0123456789abcdef';
  const scope = { projectId, worktreeId };
  const asked: string[] = [];
  const subject = await setup((url) => {
    const path = new URL(url, 'http://localhost').searchParams.get('path');
    if (path === null)
      return Promise.resolve(
        Response.json({
          environmentId,
          environment: { name: 'Live', custom: false },
          projects: [],
        }),
      );
    asked.push(path);
    return Promise.resolve(
      Response.json({
        environmentId,
        worktreeId,
        path,
        encoding: 'utf-8',
        byteLength: 4,
        text: 'Text',
      }),
    );
  });
  const files = ['notes/a.txt', 'notes/b.txt'].map((path) =>
    readTextFile({ connection: subject.connection, scope, path }),
  );
  const stop = files.map((file) => subject.registry.mount(file));
  const change = async (paths?: readonly string[]) => {
    asked.length = 0;
    subject.live()?.onNotice({
      type: 'worktree',
      ...scope,
      change: 'files',
      ...(paths ? { paths } : {}),
    });
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    await Promise.all(
      files.map((file) => readClientAtom(subject.registry, file)),
    );
    return [...asked].sort();
  };
  try {
    await Promise.all(
      files.map((file) => readClientAtom(subject.registry, file)),
    );
    expect(await change(['notes/a.txt', 'other.txt'])).toEqual(['notes/a.txt']);
    expect(await change()).toEqual(['notes/a.txt', 'notes/b.txt']);
  } finally {
    for (const dispose of stop) dispose();
    await subject.cleanup();
  }
});

it('revalidates status on reconnect, identity-relevant notices and rejected credentials only while subscribed', async () => {
  let checks = 0;
  const subject = await setup(undefined, undefined, () => {
    checks += 1;
  });
  try {
    subject.live()?.onReconnect();
    subject.live()?.onNotice({ type: 'inventory' });
    subject.live()?.onUnauthorized();
    expect(checks).toBe(3);
    await subject.close();
    subject.live()?.onReconnect();
    subject.live()?.onNotice({ type: 'inventory' });
    subject.live()?.onUnauthorized();
    expect(checks).toBe(3);
  } finally {
    await subject.cleanup();
  }
});

it.each([
  ['files', 0],
  ['reviewed', 0],
  ['git', 1],
] as const)(
  'a %s notice triggers %s GitHub refreshes',
  async (change, expected) => {
    const subject = await setup();
    let refreshes = 0;
    const stop = subject.connection.runtime
      .runSync(Reactivity.Reactivity)
      .registerUnsafe(
        [queryKeys.projectPullRequests(environmentId, projectId)],
        () => {
          refreshes += 1;
        },
      );
    try {
      subject.live()?.onNotice({
        type: 'worktree',
        projectId,
        worktreeId: '00000000000000000000000000000001',
        change,
      });
      await Promise.resolve();
      expect(refreshes).toBe(expected);
    } finally {
      stop();
      await subject.cleanup();
    }
  },
);
