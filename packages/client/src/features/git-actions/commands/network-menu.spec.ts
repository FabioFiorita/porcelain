import { Effect, Equal, Layer, Option, Schema, Stream } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { type Atom, AtomRegistry } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import {
  runGitActionRequestSchema,
  type RunGitActionRequest,
  type RunGitActionResponse,
} from '@porcelain/contracts/git-actions';
import { idleClientAtoms } from '../../../../spec/kit/client-fixture.ts';
import { readGitStatus } from '../../changes/queries/changes.ts';
import { createWorktreeConnection } from '../../../shared/api/worktree-connection.ts';
import { operationStoreFixture } from '../../../../spec/kit/operation-store.ts';
import { OperationStore } from '../ports/operation-store.ts';
import {
  checkNetworkMenuOutcome,
  networkMenu,
  retryNetworkMenuAction,
  runNetworkMenuAction,
  type NetworkMenu,
} from './network-menu.ts';

const environmentId = '44444444-4444-4444-8444-444444444444';
const scope = {
  projectId: '11111111-1111-4111-8111-111111111111',
  worktreeId: '0123456789abcdef0123456789abcdef',
};

function gitStatus(branch: { ahead: number; behind: number }) {
  return {
    environmentId,
    worktreeId: scope.worktreeId,
    statusToken: 'a'.repeat(64),
    consistency: 'best-effort',
    headOid: null,
    inProgress: null,
    mergeHeadOid: null,
    headCommit: null,
    changes: [],
    branch: {
      upstreamOid: null,
      name: 'main',
      upstream: 'origin/main',
      remoteName: 'origin',
      sourceRef: 'refs/heads/main',
      stashes: [],
      discarded: [],
      ...branch,
    },
  };
}

type Answer = (request: RunGitActionRequest) => Partial<RunGitActionResponse>;

const owned: (() => Promise<void>)[] = [];

function setup(
  branch: { ahead: number; behind: number },
  answer: Answer,
  operations = operationStoreFixture().store,
) {
  const sent: RunGitActionRequest[] = [];
  const reads: string[] = [];
  let drawn = 0;
  const requests = new Map<string, RunGitActionRequest>();
  const receiptOf = (request: RunGitActionRequest): RunGitActionResponse => ({
    ...scope,
    requestId: request.requestId,
    action: request.input.action,
    state: 'running',
    progress: [],
    acceptedAt: '2026-12-01T10:00:00.000Z',
    ...answer(request),
  });
  const lifetime = createWorktreeConnection(
    {
      environmentId,
      timeoutMs: 10_000,
      transport: (path, init) => {
        if (path === '/api/review-git-settings')
          return Promise.resolve(
            Response.json({
              revision: 1,
              settings: {
                pullStrategy: 'merge',
                collapseSpecs: false,
                archiveDeleteWorktree: false,
                archiveDeleteLocalBranch: false,
                archiveDeleteRemoteBranch: false,
              },
            }),
          );
        if (path.endsWith('/git/status'))
          return Promise.resolve(Response.json(gitStatus(branch)));
        if (path.endsWith('/git/actions') && init?.body instanceof Uint8Array) {
          const request = Schema.decodeUnknownSync(runGitActionRequestSchema)(
            JSON.parse(new TextDecoder().decode(init.body)),
          );
          sent.push(request);
          requests.set(request.requestId, request);
          return Promise.resolve(Response.json(receiptOf(request)));
        }
        const read = /\/git\/receipts\/(.+)$/.exec(path)?.[1];
        if (read) {
          reads.push(read);
          const request = requests.get(read);
          return request
            ? Promise.resolve(Response.json(receiptOf(request)))
            : Promise.reject(new Error(`Unknown receipt ${read}`));
        }
        return Promise.reject(new Error(`Unexpected request ${path}`));
      },
    },
    undefined,
    Layer.merge(
      Layer.succeed(OperationStore, operations),
      Layer.succeed(
        SecureRandom.SecureRandom,
        SecureRandom.make((size) => {
          drawn += 1;
          return Uint8Array.from({ length: size }, (_, index) =>
            index === 0 ? drawn : index,
          );
        }),
      ),
    ),
  );
  const registry = AtomRegistry.make();
  owned.push(async () => {
    registry.dispose();
    await lifetime.close();
  });
  const selection = {
    connection: Equal.byReference({ ...lifetime.connection, operations }),
    scope,
  };
  const menu = networkMenu(selection);
  const until = (accepts: (menu: NetworkMenu) => boolean) =>
    Effect.runPromise(
      AtomRegistry.toStream(registry, menu).pipe(
        Stream.filter(accepts),
        Stream.take(1),
        Stream.runHead,
        Effect.map(Option.getOrThrow),
      ),
    );
  const call = <Arg, A, E>(atom: Atom.AtomResultFn<Arg, A, E>, arg: Arg) => {
    registry.set(atom, arg);
    return Effect.runPromise(
      AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }),
    );
  };
  return {
    sent,
    reads,
    registry,
    menu,
    until,
    operations,
    selection,
    run: (action: 'fetch' | 'pull' | 'push') =>
      call(runNetworkMenuAction(selection), action),
    retry: () => call(retryNetworkMenuAction(selection), undefined),
    checkOutcome: () => call(checkNetworkMenuOutcome(selection), undefined),
  };
}

const cleanup = async () => {
  for (const close of owned.splice(0)) await close();
};

const ready = (menu: NetworkMenu) =>
  !menu.actions.fetch.pending &&
  !menu.actions.pull.pending &&
  !menu.actions.push.pending &&
  menu.actions.pull.blocker !==
    'Reading Changes & Git settings for this computer…';

it('pushes the ahead branch to its upstream and reports Push like Fetch and Pull', async () => {
  const subject = setup({ ahead: 2, behind: 0 }, () => ({
    state: 'succeeded',
  }));
  const stop = subject.registry.mount(subject.menu);
  try {
    expect((await subject.until(ready)).actions).toEqual({
      fetch: { label: 'Fetch', blocker: undefined, pending: false },
      pull: { label: 'Pull', blocker: undefined, pending: false },
      push: { label: 'Push', blocker: undefined, pending: false },
    });
    expect(await subject.run('push')).toEqual({
      title: 'Pushed 2 commits',
      description: 'To `origin/main`',
      type: 'success',
    });
    expect(subject.sent.map((request) => request.input)).toEqual([
      {
        action: 'push',
        remoteName: 'origin',
        destinationRef: 'refs/heads/main',
        allowCreate: false,
      },
    ]);
    expect(subject.registry.get(subject.menu)).toMatchObject({
      running: undefined,
      result: { title: 'Pushed', type: 'success' },
      retryAction: undefined,
    });
  } finally {
    stop();
    await cleanup();
  }
});

it('shows why Push is blocked and refuses to run it', async () => {
  const subject = setup({ ahead: 1, behind: 3 }, () => {
    throw new Error('Push must not be sent');
  });
  const stop = subject.registry.mount(subject.menu);
  try {
    expect((await subject.until(ready)).actions.push).toEqual({
      label: 'Push',
      blocker: 'Pull the upstream changes before pushing.',
      pending: false,
    });
    expect(await subject.run('push')).toEqual({
      title: 'Push did not run',
      description: 'Pull the upstream changes before pushing.',
      type: 'error',
    });
    expect(subject.sent).toEqual([]);
    expect(subject.registry.get(subject.menu)).toMatchObject({
      result: {
        title: 'Push did not run',
        description: 'Pull the upstream changes before pushing.',
        type: 'error',
      },
      retryAction: 'push',
    });
  } finally {
    stop();
    await cleanup();
  }
});

it('pushes a commit made a moment ago, while its Git status is still being read', async () => {
  const branch = { ahead: 0, behind: 0 };
  const subject = setup(branch, () => ({ state: 'succeeded' }));
  const stop = subject.registry.mount(subject.menu);
  try {
    await subject.until(ready);
    branch.ahead = 1;
    subject.registry.refresh(readGitStatus(subject.selection));
    expect((await subject.run('push'))?.title).toBe('Pushed 1 commit');
    expect(subject.sent).toHaveLength(1);
  } finally {
    stop();
    await cleanup();
  }
});

it('keeps a running Fetch, with Check outcome, after the menu is closed and reopened', async () => {
  let state: RunGitActionResponse['state'] = 'running';
  const subject = setup({ ahead: 0, behind: 0 }, () => ({
    state,
    progress: ['Receiving objects'],
  }));
  const stop = subject.registry.mount(subject.menu);
  await subject.until(ready);
  void subject.run('fetch');
  const running = await subject.until((menu) => Boolean(menu.running));
  stop();
  await idleClientAtoms(subject.registry);
  const reopened = subject.registry.mount(subject.menu);
  try {
    const shown = await subject.until(
      (menu) => Boolean(menu.running) && ready(menu),
    );
    expect(running.running).toMatchObject({
      action: 'fetch',
      checking: false,
    });
    expect(shown.running?.action).toBe('fetch');
    expect(shown.running?.operation.receipt?.progress).toEqual([
      'Receiving objects',
    ]);
    expect(shown.actions.pull.blocker).toBe('A Git action is in progress.');
    state = 'succeeded';
    expect(await subject.checkOutcome()).toEqual({
      title: 'Fetched',
      description: 'From `origin/main`',
      type: 'success',
    });
    expect(subject.reads).toHaveLength(1);
    expect(subject.registry.get(subject.menu).running).toBeUndefined();
  } finally {
    reopened();
    await cleanup();
  }
});

it('offers Retry for a rejected Pull and runs Pull again', async () => {
  const subject = setup({ ahead: 0, behind: 1 }, () => ({
    state: 'rejected',
    message: 'Remote unavailable',
  }));
  const stop = subject.registry.mount(subject.menu);
  try {
    await subject.until(ready);
    await subject.run('pull');
    expect(subject.registry.get(subject.menu)).toMatchObject({
      result: {
        title: 'Pull did not run',
        description: 'Remote unavailable',
        type: 'error',
      },
      retryAction: 'pull',
    });
    await subject.retry();
    expect(subject.sent.map((request) => request.input.action)).toEqual([
      'pull',
      'pull',
    ]);
  } finally {
    stop();
    await cleanup();
  }
});
