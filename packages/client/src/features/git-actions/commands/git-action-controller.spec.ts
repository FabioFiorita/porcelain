import { operationStoreFixture } from '../../../../spec/kit/operation-store.ts';

import { Cause, Equal, Exit, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import type { Context } from 'effect';
import { AsyncResult, Atom, AtomRegistry } from 'effect/reactivity';
import { readChanges } from '@porcelain/client/changes';
import { expect } from 'vite-plus/test';
import { it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import {
  runGitActionRequestSchema,
  type RunGitActionRequest,
  type RunGitActionResponse,
} from '@porcelain/contracts/git-actions';
import {
  createWorktreeConnection,
  type Transport,
} from '@porcelain/client/transport';
import { OperationStore, operationKey } from '@porcelain/client/git-actions';
import {
  networkMenuAttemptNotice,
  networkMenuFeedback,
  type NetworkMenuAttempt,
} from '../queries/network-menu.ts';
import {
  switchWorktreeBranch,
  recoverWorktreeBranchSwitch,
  readWorktreeBranchSwitch,
} from '@porcelain/client/projects';
import {
  runGitAction,
  gitActionCommands,
  recoverGitAction,
  startNewGitAction,
} from './git-action-controller.ts';

import { runNetworkAction } from './git-menu.ts';

const scope = {
  projectId: '11111111-1111-4111-8111-111111111111',
  worktreeId: '0123456789abcdef0123456789abcdef',
};
const requestId = '22222222-2222-4222-8222-222222222222';
const nextRequestId = '33333333-3333-4333-8333-333333333333';
const input: Pick<RunGitActionRequest, 'input' | 'expected'> = {
  input: { action: 'commit', message: 'Save changes', paths: ['file.ts'] },
  expected: {
    headOid: undefined,
    branch: undefined,
    inProgress: undefined,
    mergeHeadOid: undefined,
  },
};
const receipt: RunGitActionResponse = {
  ...scope,
  requestId,
  action: 'commit',
  state: 'succeeded',
  acceptedAt: '2026-10-05T10:00:00.000Z',
  progress: [],
};

function setup(
  transport: Transport,
  operations: Context.Service.Shape<
    typeof OperationStore
  > = operationStoreFixture().store,
) {
  const registry = AtomRegistry.make();
  let ids = 0;
  const lifetime = createWorktreeConnection(
    {
      environmentId: '44444444-4444-4444-8444-444444444444',
      transport,
      timeoutMs: 1000,
    },
    undefined,
    Layer.merge(
      Layer.succeed(OperationStore, operations),
      Layer.succeed(
        SecureRandom.SecureRandom,
        SecureRandom.make(() => {
          ids++;
          return new Uint8Array(
            requestId
              .replaceAll('-', '')
              .match(/../g)
              ?.map((part) => parseInt(part, 16)) ?? [],
          );
        }),
      ),
    ),
  );
  const connection = Equal.byReference({
    ...lifetime.connection,
    operations,
  });
  const selection = { connection, scope, action: 'commit' as const };
  const command = runGitAction(selection);
  const recover = recoverGitAction(selection);
  const startNew = startNewGitAction(selection);
  const execute = <Input, A, E>(
    atom: Atom.AtomResultFn<Input, A, E>,
    input: Input,
  ) => {
    registry.set(atom, input);
    return Effect.runPromise(
      AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true }),
    );
  };
  return {
    execute,
    connection,
    commands: gitActionCommands(selection, registry),
    key: operationKey(scope, 'commit'),
    command,
    operations,
    registry,
    ids: () => ids,
    run: (request: Pick<RunGitActionRequest, 'input' | 'expected'> = input) =>
      execute(command, request),
    recovery: recover,
    recover: () => execute(recover, undefined),
    startNew: (missingRequestId?: string) =>
      execute(startNew, missingRequestId),
    close: async () => {
      registry.dispose();
      await lifetime.close();
    },
  };
}

it.effect(
  'composes recovery and reset without losing the retained write identity',
  () =>
    Effect.gen(function* () {
      const sent: string[] = [];
      const subject = yield* Effect.acquireRelease(
        Effect.sync(() => setup(disconnectFirstWrite(sent))),
        (subject) => Effect.promise(subject.close),
      );
      const recorded: RunGitActionRequest[] = [];
      const failed = yield* Effect.exit(
        subject.commands.run(input.input, input.expected, (request) =>
          recorded.push(request),
        ),
      );
      expect(recorded.map((request) => request.requestId)).toEqual([requestId]);
      expect(Exit.isFailure(failed)).toBe(true);
      expect(
        subject.operations.state.value.operations.get(subject.key)?.requestId,
      ).toBe(requestId);
      expect(yield* subject.commands.recover()).toEqual(receipt);
      expect(sent).toHaveLength(1);
      expect(subject.ids()).toBe(1);
      yield* subject.commands.startNew();
      expect(
        subject.operations.state.value.operations.get(subject.key),
      ).toBeUndefined();
      expect(subject.registry.get(subject.command)._tag).toBe('Initial');
      expect(subject.registry.get(subject.recovery)._tag).toBe('Initial');
    }),
);

it('retains the original request after an unanswered write and reads its receipt without submitting again', async () => {
  const sent: string[] = [];
  const reads: string[] = [];
  const subject = setup(disconnectFirstWrite(sent, reads));
  try {
    await expect(subject.run()).rejects.toThrow('Could not reach Porcelain');
    await expect(subject.run()).rejects.toThrow('Check the existing receipt');
    expect(sent).toHaveLength(1);
    await expect(subject.recover()).resolves.toEqual(receipt);
    expect(await new Response(sent[0]).json()).toEqual({
      requestId,
      input: { action: 'commit', message: 'Save changes', paths: ['file.ts'] },
      expected: {
        headOid: null,
        branch: null,
        inProgress: null,
        mergeHeadOid: null,
      },
    });
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain(`/git/receipts/${requestId}`);
    expect(subject.ids()).toBe(1);
    expect(
      subject.operations.state.value.operations.get(subject.key)?.receipt,
    ).toEqual(receipt);
  } finally {
    await subject.close();
  }
});

it('follows a running recovery receipt until the terminal result is delivered', async () => {
  const read = Promise.withResolvers<void>();
  const subject = setup((path) => {
    if (path.endsWith(`/git/receipts/${requestId}`)) {
      read.resolve();
      return Promise.resolve(Response.json({ ...receipt, state: 'running' }));
    }
    return Promise.reject(new Error('Lost response'));
  });
  try {
    await expect(subject.run()).rejects.toThrow('Could not reach Porcelain');
    const recovered = subject.recover();
    await read.promise;
    await Effect.runPromise(subject.operations.accept(receipt));
    await expect(recovered).resolves.toEqual(receipt);
  } finally {
    await subject.close();
  }
});

it('keeps an unanswered operation blocked when its receipt is missing instead of submitting it again', async () => {
  let writes = 0;
  let reads = 0;
  const subject = setup((path) => {
    if (path.endsWith(`/git/receipts/${requestId}`)) {
      reads++;
      return Promise.resolve(
        Response.json(
          {
            statusCode: 404,
            error: 'Not Found',
            message: 'Git action receipt not found',
          },
          { status: 404 },
        ),
      );
    }
    writes++;
    return Promise.reject(new Error('Lost response'));
  });
  try {
    await expect(subject.run()).rejects.toThrow('Could not reach Porcelain');
    await expect(subject.recover()).rejects.toThrow(
      'This operation was not submitted again.',
    );
    await expect(subject.run()).rejects.toThrow('Check the existing receipt');
    expect(writes).toBe(1);
    expect(reads).toBe(1);
    expect(
      subject.operations.state.value.operations.get(subject.key)?.requestId,
    ).toBe(requestId);
  } finally {
    await subject.close();
  }
});

it('clears the checked missing receipt without sending another Git write', async () => {
  let writes = 0;
  let retained: string | null = null;
  const { store } = operationStoreFixture({
    key: 'pending-actions',
    storage: {
      getItem: () => retained,
      setItem: (_, value) => {
        retained = value;
      },
      removeItem: () => {
        retained = null;
      },
    },
  });
  const subject = setup((path) => {
    if (path.endsWith(`/git/receipts/${requestId}`))
      return Promise.resolve(
        Response.json(
          {
            statusCode: 404,
            error: 'Not Found',
            message: 'Git action receipt not found',
          },
          { status: 404 },
        ),
      );
    writes++;
    return Promise.reject(new Error('Lost response'));
  }, store);
  try {
    await expect(subject.run()).rejects.toThrow('Could not reach Porcelain');
    const missing: unknown = await subject
      .recover()
      .catch((error: unknown) => error);
    expect(missing).toMatchObject({ reason: 'receipt-unavailable', requestId });
    expect(await subject.startNew(nextRequestId)).toBe(false);
    expect(await subject.startNew(requestId)).toBe(true);
    expect(
      subject.operations.state.value.operations.get(subject.key),
    ).toBeUndefined();
    expect(retained).toBeNull();
    expect(writes).toBe(1);
  } finally {
    await subject.close();
  }
});

it('recovers a lost sidebar branch-switch response with the original durable request and receipt identity', async () => {
  const sent: string[] = [];
  const reads: string[] = [];
  const switched = {
    ...receipt,
    action: 'switch' as const,
    result: { branch: 'topic', headOid: 'b'.repeat(40) },
  };
  const subject = setup((path, init) => {
    if (path.endsWith(`/git/receipts/${requestId}`)) {
      reads.push(path);
      return Promise.resolve(Response.json(switched));
    }
    if (path.endsWith('/git/status'))
      return Promise.resolve(
        Response.json({
          environmentId: '44444444-4444-4444-8444-444444444444',
          worktreeId: scope.worktreeId,
          statusToken: 'a'.repeat(64),
          consistency: 'best-effort',
          headOid: 'a'.repeat(40),
          inProgress: null,
          mergeHeadOid: null,
          headCommit: null,
          changes: [],
          branch: {
            name: 'main',
            upstream: null,
            ahead: 0,
            behind: 0,
            remoteName: null,
            sourceRef: null,
            upstreamOid: null,
            stashes: [],
            discarded: [],
          },
        }),
      );
    if (!(init?.body instanceof Uint8Array))
      throw new Error('Expected encoded branch-switch request');
    sent.push(new TextDecoder().decode(init.body));
    return sent.length === 1
      ? Promise.reject(new Error('Lost response after branch switched'))
      : Promise.resolve(Response.json(switched));
  });
  try {
    const selection = { connection: subject.connection, scope };
    const state = readWorktreeBranchSwitch(selection);
    await expect(
      subject.execute(switchWorktreeBranch(selection), 'refs/heads/topic'),
    ).rejects.toThrow('Could not reach Porcelain');
    expect(
      subject.operations.state.value.operations.get(
        operationKey(scope, 'switch'),
      )?.requestId,
    ).toBe(requestId);
    expect(state.value.unresolved).toBe(true);
    expect(
      await subject.execute(recoverWorktreeBranchSwitch(selection), undefined),
    ).toEqual(switched);
    expect(state.value.unresolved).toBe(false);
    expect(sent).toHaveLength(1);
    expect(reads).toHaveLength(1);
    expect(
      Schema.decodeUnknownSync(runGitActionRequestSchema)(
        JSON.parse(sent[0] ?? ''),
      ),
    ).toMatchObject({
      requestId,
      input: { action: 'switch', targetRef: 'refs/heads/topic' },
    });
    expect(subject.ids()).toBe(1);
  } finally {
    await subject.close();
  }
});

it('refuses an action mismatch before retaining a request or contacting the server', async () => {
  let sent = 0;
  const subject = setup(() => {
    sent += 1;
    return Promise.resolve(Response.json(receipt));
  });
  try {
    await expect(
      subject.run({
        ...input,
        input: {
          action: 'stash-create',
          message: 'Save changes',
          includeUntracked: true,
        },
      }),
    ).rejects.toThrow('Action mismatch');
    expect(sent).toBe(0);
    expect(subject.ids()).toBe(0);
    expect([...subject.operations.state.value.operations.values()]).toEqual([]);
  } finally {
    await subject.close();
  }
});

it('rejects a receipt for another worktree without accepting it into the retained operation', async () => {
  const subject = setup(() =>
    Promise.resolve(
      Response.json({
        ...receipt,
        worktreeId: 'abcdef0123456789abcdef0123456789',
      }),
    ),
  );
  try {
    await expect(subject.run()).rejects.toThrow('connected context changed');
    expect(
      subject.operations.state.value.operations.get(subject.key)?.receipt,
    ).toBeUndefined();
  } finally {
    await subject.close();
  }
});

it('rejects an old receipt when a newer operation replaces it during cache refresh', async () => {
  const refreshStarted = Promise.withResolvers<void>();
  const refresh = Promise.withResolvers<Response>();
  let reads = 0;
  const before = {
    environmentId: '44444444-4444-4444-8444-444444444444',
    worktreeId: scope.worktreeId,
    statusToken: 'a'.repeat(64),
    headOid: null,
    branch: null,
    inProgress: null,
    mergeHeadOid: null,
    changes: [],
  };
  const subject = setup((path) => {
    if (!path.endsWith('/changes'))
      return Promise.resolve(Response.json(receipt));
    if (++reads === 1) return Promise.resolve(Response.json(before));
    refreshStarted.resolve();
    return refresh.promise;
  });
  const query = readChanges({ connection: subject.connection, scope });
  const unsubscribe = subject.registry.mount(query);
  await Effect.runPromise(AtomRegistry.getResult(subject.registry, query));
  try {
    const result = subject.run();
    const failure = expect(result).rejects.toThrow('connected context changed');
    await refreshStarted.promise;
    await Effect.runPromise(
      subject.operations.set(subject.key, {
        ...scope,
        requestId: nextRequestId,
        request: { ...input, requestId: nextRequestId },
      }),
    );
    refresh.resolve(Response.json({ ...before, statusToken: 'b'.repeat(64) }));
    await failure;
    expect(
      subject.operations.state.value.operations.get(subject.key),
    ).toMatchObject({
      requestId: nextRequestId,
    });
    expect(
      subject.operations.state.value.operations.get(subject.key)?.receipt,
    ).toBeUndefined();
  } finally {
    refresh.resolve(Response.json(before));
    unsubscribe();
    await subject.close();
  }
});

it('keeps an accepted running request recoverable when its caller cancels waiting', async () => {
  const received = Promise.withResolvers<void>();
  const subject = setup(() =>
    Promise.resolve(Response.json({ ...receipt, state: 'running' })),
  );
  const unsubscribe = subject.operations.state.subscribe(() => {
    if (
      subject.operations.state.value.operations.get(subject.key)?.receipt
        ?.state === 'running'
    )
      received.resolve();
  });

  try {
    subject.registry.set(subject.command, input);
    const result = Effect.runPromiseExit(
      AtomRegistry.getResult(subject.registry, subject.command, {
        suspendOnWaiting: true,
      }),
    );
    await received.promise;
    subject.registry.set(subject.command, Atom.Interrupt);
    expect(Exit.isFailure(await result)).toBe(true);
    expect(
      subject.operations.state.value.operations.get(subject.key)?.requestId,
    ).toBe(requestId);
    expect(await subject.startNew()).toBe(false);
    expect(await Effect.runPromise(subject.operations.accept(receipt))).toBe(
      true,
    );
    expect(await subject.startNew()).toBe(true);
    expect([...subject.operations.state.value.operations.values()]).toEqual([]);
  } finally {
    unsubscribe();
    await subject.close();
  }
});

it('does not send or publish a Git operation when its recovery identity cannot be persisted', async () => {
  let sent = 0;
  let notified = 0;
  const operations = operationStoreFixture({
    key: 'device-operations',
    storage: {
      getItem: () => null,
      setItem: () => {
        throw new Error('Storage full');
      },
      removeItem: () => {},
    },
  }).store;
  const unsubscribe = operations.state.subscribe(() => {
    notified += 1;
  });
  const subject = setup(() => {
    sent += 1;
    return Promise.resolve(Response.json(receipt));
  }, operations);
  try {
    await expect(subject.run()).rejects.toThrow(
      'Could not save the Git operation',
    );
    expect(sent).toBe(0);
    expect(notified).toBe(0);
    expect([...operations.state.value.operations.values()]).toEqual([]);
  } finally {
    unsubscribe();
    await subject.close();
  }
});

function disconnectFirstWrite(sent: string[], reads: string[] = []): Transport {
  return (path, init) => {
    if (path.endsWith(`/git/receipts/${requestId}`)) {
      reads.push(path);
      return Promise.resolve(Response.json(receipt));
    }
    if (!(init?.body instanceof Uint8Array))
      throw new Error('Expected encoded write');
    sent.push(new TextDecoder().decode(init.body));
    return sent.length === 1
      ? Promise.reject(new Error('Disconnected after send'))
      : Promise.resolve(Response.json(receipt));
  };
}

it.each([undefined, 'fetch', 'pull'] as const)(
  'shows unrecorded errors after %s with Retry and ignores superseded requests',
  async (previousAction) => {
    let rejectWrites = false;
    const { store } = operationStoreFixture(undefined, {
      read: () => Effect.succeed(null),
      write: () =>
        Effect.try(() => {
          if (rejectWrites) throw new Error('Device storage full');
        }),
      clear: () => Effect.void,
    });
    const previousRequest = {
      requestId: nextRequestId,
      input: {
        action: previousAction ?? 'fetch',
        remoteName: 'origin',
        sourceRef: 'refs/heads/main',
      },
      expected: input.expected,
    };
    if (previousAction) {
      await Effect.runPromise(
        store.set(operationKey(scope, previousAction), {
          ...scope,
          requestId: nextRequestId,
          request: previousRequest,
          receipt: {
            ...receipt,
            requestId: nextRequestId,
            action: previousAction,
            state: 'succeeded',
          },
        }),
      );
    }
    const subject = setup(
      () => Promise.reject(new Error('Must not send an unrecorded operation')),
      store,
    );
    const commands = gitActionCommands(
      { connection: subject.connection, scope, action: 'pull' },
      subject.registry,
    );
    const attempt: NetworkMenuAttempt = {
      action: 'pull',
      previous: networkMenuFeedback(store.state.value, scope).selected
        ?.operation,
    };
    try {
      rejectWrites = true;
      const failed = await Effect.runPromiseExit(
        commands.run(
          {
            action: 'pull',
            remoteName: 'origin',
            sourceRef: 'refs/heads/main',
            strategy: 'merge',
          },
          input.expected,
          (request) => {
            attempt.request = request;
          },
        ),
      );
      expect(Exit.isFailure(failed)).toBe(true);
      if (!Exit.isFailure(failed)) throw new Error('Expected storage failure');
      const error = Cause.squash(failed.cause);
      expect(error).toMatchObject({
        message:
          'Could not save the Git operation. Check device storage before trying again.',
      });
      expect(attempt.request).toBeUndefined();
      const notice = networkMenuAttemptNotice(
        store.state.value,
        scope,
        attempt,
        {
          title: 'Pull outcome not confirmed',
          description: error instanceof Error ? error.message : String(error),
          type: 'error',
        },
      );
      expect(notice).toBeDefined();
      expect(
        networkMenuFeedback(store.state.value, scope, notice),
      ).toMatchObject({
        result: {
          title: 'Pull outcome not confirmed',
          description:
            'Could not save the Git operation. Check device storage before trying again.',
          type: 'error',
        },
        retryAction: 'pull',
      });
      let preflight: ReturnType<typeof networkMenuAttemptNotice>;
      await Effect.runPromise(
        runNetworkAction(
          {
            details: {
              result: AsyncResult.success({
                environmentId: '44444444-4444-4444-8444-444444444444',
                worktreeId: scope.worktreeId,
                statusToken: 'seen',
                changes: [],
                consistency: 'best-effort',
                headOid: undefined,
                inProgress: undefined,
                mergeHeadOid: undefined,
                headCommit: undefined,
              }),
              read: () => Effect.die('Must use the confirmed status'),
            },
            enableDetails: () => undefined,
            pull: { kind: 'ready', strategy: 'merge' },
            onProgress: () => undefined,
            notify: () => undefined,
            onResult: (notice) => {
              preflight = networkMenuAttemptNotice(
                store.state.value,
                scope,
                attempt,
                notice,
              );
            },
          },
          { run: () => Effect.die('Must not submit invalid input') },
          'pull',
          undefined,
        ),
      );
      expect(
        networkMenuFeedback(store.state.value, scope, preflight),
      ).toMatchObject({
        result: {
          description: 'Check out a branch before using the remote.',
          type: 'error',
        },
        retryAction: 'pull',
      });
      rejectWrites = false;
      const superseding = {
        ...previousRequest,
        requestId,
        input: {
          action: 'pull' as const,
          remoteName: 'origin',
          sourceRef: 'refs/heads/main',
        },
      };
      await Effect.runPromise(
        store.set(operationKey(scope, 'pull'), {
          ...scope,
          requestId,
          request: superseding,
        }),
      );
      const late = {
        title: 'Pull outcome not confirmed',
        description: 'Old request failed',
        type: 'error' as const,
      };
      expect(
        networkMenuAttemptNotice(store.state.value, scope, attempt, late),
      ).toBeUndefined();
      expect(
        networkMenuAttemptNotice(
          store.state.value,
          scope,
          {
            action: previousAction ?? 'fetch',
            previous: undefined,
            request: previousRequest,
          },
          late,
        ),
      ).toBeUndefined();
    } finally {
      await subject.close();
    }
  },
);
