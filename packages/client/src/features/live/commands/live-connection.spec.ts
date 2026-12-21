import { idleLiveConnectionInput } from '../../../../spec/kit/client-fixture.ts';
import { ENVIRONMENT_PROTOCOL } from '@porcelain/contracts/shared';
import { expect, it } from 'vite-plus/test';
import { Redacted, Effect, Exit, Fiber, Layer, ManagedRuntime } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { AtomRegistry } from 'effect/reactivity';
import { FileDrafts, retainFileDraft } from '@porcelain/client/files';
import { operationKey } from '@porcelain/client/git-actions';
import type { AccessPlatformValue } from '@porcelain/client/access';
import { LIVE_REVISION_HEADER } from '@porcelain/contracts/access';
import { openLiveConnection, openRemoteConnection } from './live-connection.ts';

it('tells its live session the revision each answer was stamped with', async () => {
  const input = idleLiveConnectionInput(
    'environment',
    'https://machine.example',
  );
  const stamps = ['7', undefined, 'not-a-revision', '-1'];
  const observed: number[] = [];
  const connection = openLiveConnection(
    {
      ...input,
      transport: () => {
        const stamp = stamps.shift();
        return Promise.resolve(
          Response.json(
            {},
            stamp === undefined
              ? undefined
              : { headers: { [LIVE_REVISION_HEADER]: stamp } },
          ),
        );
      },
      liveUpdates: {
        ...input.liveUpdates,
        observeRevision: (revision) => observed.push(revision),
      },
    },
    Layer.succeed(
      SecureRandom.SecureRandom,
      SecureRandom.make((length) => new Uint8Array(length)),
    ),
    ManagedRuntime.make(FileDrafts.layer).memoMap,
  );
  try {
    for (let index = 0; index < 4; index += 1)
      await connection.transport('/api/inventory');
    expect(observed).toEqual([7]);
  } finally {
    await connection.close();
  }
});

it('adopts a replacement remote connection without releasing application drafts or reusing its operations', async () => {
  const application = ManagedRuntime.make(FileDrafts.layer);
  const drafts = application.runSync(FileDrafts);
  const registry = AtomRegistry.make();
  const open = (address: string, send: AccessPlatformValue['send']) => {
    return openRemoteConnection(
      {
        environmentId: 'environment',
        address,
        send,
        credential: Redacted.make('test-credential'),
        deviceId: 'device',
        timeoutMs: 1000,
        socket: () => Effect.die('This file save must not open a live socket'),
      },
      Layer.succeed(
        SecureRandom.SecureRandom,
        SecureRandom.make((length) => new Uint8Array(length)),
      ),
      application.memoMap,
    );
  };
  let staleRequests = 0;
  const original = open('https://first.example', () => {
    staleRequests++;
    return Promise.resolve(Response.json({}));
  });
  const originalConnection = original;
  const written: { url: string; body: string }[] = [];
  const replacement = open('https://second.example', (url, init) => {
    if (url.pathname === '/api/health')
      return Promise.resolve(
        Response.json({ status: 'ok', environmentId: 'environment' }),
      );
    if (url.pathname === '/api/environment')
      return Promise.resolve(
        Response.json({
          environmentId: 'environment',
          name: 'Development server',
          version: null,
          protocol: ENVIRONMENT_PROTOCOL,
        }),
      );
    if (url.pathname === '/api/session')
      return Promise.resolve(Response.json({ kind: 'owner' }));
    const body = init?.body;
    if (!(body instanceof Uint8Array))
      throw new Error('Expected encoded request bytes');
    written.push({ url: url.href, body: new TextDecoder().decode(body) });
    return Promise.resolve(
      Response.json({ path: 'README.md', contentFingerprint: 'b'.repeat(64) }),
    );
  });
  const scope = { projectId: 'project', worktreeId: 'a'.repeat(32) };
  try {
    const draft = await Effect.runPromise(
      AtomRegistry.getResult(
        registry,
        retainFileDraft({
          connection: originalConnection,
          scope,
          path: 'README.md',
          text: 'Saved',
          fingerprint: 'a'.repeat(64),
        }),
      ),
    );
    await original.close();
    expect(originalConnection.isClosed()).toBe(true);
    expect(originalConnection.operations.state.value.closed).toBe(true);
    expect(drafts.entries(originalConnection).size).toBe(1);
    expect(draft.claim('editor')).toBe(true);
    draft.release('editor');
    const current = replacement;
    expect(current.operations).not.toBe(originalConnection.operations);
    expect(current.operations.state.value.closed).toBe(false);
    await Effect.runPromise(draft.change('Saved after reconnect'));
    expect(await Effect.runPromise(draft.save())).toBe(true);
    expect(draft.state.value.savedText).toBe('Saved after reconnect');
    expect(staleRequests).toBe(0);
    expect(written).toEqual([
      {
        url: `https://second.example/api/worktrees/${scope.worktreeId}/files`,
        body: JSON.stringify({
          kind: 'write',
          path: 'README.md',
          text: 'Saved after reconnect',
          expectedFingerprint: 'a'.repeat(64),
        }),
      },
    ]);
  } finally {
    registry.dispose();
    await original.close();
    await replacement.close();
    await application.dispose();
  }
});

it('clears operations and interrupts receipt waits in the same lifetime as requests and platform resources', async () => {
  const application = ManagedRuntime.make(FileDrafts.layer);
  application.runSync(FileDrafts);
  const events: string[] = [];
  const connection = openLiveConnection(
    idleLiveConnectionInput('environment', 'https://machine.example'),
    Layer.effect(
      SecureRandom.SecureRandom,
      Effect.acquireRelease(
        Effect.sync(() => {
          events.push('open');
          return SecureRandom.make((length) => new Uint8Array(length));
        }),
        () =>
          Effect.sync(() => {
            events.push('close');
          }),
      ),
    ),
    application.memoMap,
  );
  const scope = { projectId: 'project', worktreeId: 'a'.repeat(32) };
  const requestId = '11111111-1111-4111-8111-111111111111';
  const key = operationKey(scope, 'fetch');
  const request = {
    requestId,
    input: {
      action: 'fetch' as const,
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
  try {
    const random = connection.runtime.runSync(SecureRandom.SecureRandom);
    expect(connection.runtime.runSync(SecureRandom.SecureRandom)).toBe(random);
    await connection.runtime.runPromise(
      connection.operations.set(key, { ...scope, requestId, request }),
    );
    const waiting = connection.runtime.runFork(
      connection.operations.wait(key, requestId),
    );
    const closed = connection.isClosed;
    await connection.close();
    expect(closed()).toBe(true);
    expect(connection.operations.state.value).toMatchObject({
      closed: true,
      operations: new Map(),
    });
    expect(Exit.isFailure(await Effect.runPromise(Fiber.await(waiting)))).toBe(
      true,
    );
    expect(events).toEqual(['open', 'close']);
  } finally {
    await connection.close();
    await application.dispose();
  }
});
