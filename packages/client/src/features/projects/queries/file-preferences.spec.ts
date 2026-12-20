import {
  readFilePreferences,
  setFilePreference,
} from '@porcelain/client/projects';
import { queryKeys, type Transport } from '@porcelain/client/transport';
import { Effect, Option, Stream } from 'effect';
import { AsyncResult, AtomRegistry, Reactivity } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import {
  clientFixtures,
  visitClientRead,
} from '../../../../spec/kit/client-fixture.ts';
import { holdFirstRead } from '../../../../spec/kit/held-transport.ts';

const environmentId = '44444444-4444-4444-8444-444444444444';
const projectId = '55555555-5555-4555-8555-555555555555';
const create = clientFixtures(environmentId);
function fixture(transport: Transport) {
  const subject = create(transport);
  return {
    ...subject,
    state: readFilePreferences({ connection: subject.connection, projectId }),
  };
}

function read(subject: ReturnType<typeof fixture>) {
  return Effect.runPromise(
    AtomRegistry.getResult(subject.registry, subject.state, {
      suspendOnWaiting: true,
    }),
  );
}

it('keeps confirmed pins and hiding visible when their reader reopens during refresh', async () => {
  const held = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  const saved = {
    preferences: [{ path: 'config', hidden: true, pinned: true }],
  };
  let reads = 0;
  const subject = fixture(() => {
    if (++reads === 1) return Promise.resolve(Response.json(saved));
    started.resolve();
    return held.promise;
  });
  expect(await visitClientRead(subject.registry, subject.state)).toEqual(saved);
  const stop = subject.registry.mount(subject.state);
  try {
    await started.promise;
    expect(subject.registry.get(subject.state)).toMatchObject({
      _tag: 'Success',
      value: saved,
      waiting: true,
    });
    held.resolve(Response.json({ preferences: [] }));
    expect(await read(subject)).toEqual({ preferences: [] });
  } finally {
    held.resolve(Response.json(saved));
    stop();
  }
});

it('a complete write response replaces an unfinished older read and survives a failed refresh', async () => {
  const pendingRead = holdFirstRead();
  const { held, started } = pendingRead;
  const saved = {
    preferences: [{ path: 'README.md', hidden: true, pinned: true }],
  };
  const subject = fixture((_, init) => {
    if (init?.method === 'PUT') return Promise.resolve(Response.json(saved));
    return pendingRead.read();
  });
  const stop = subject.registry.mount(subject.state);
  try {
    await started.promise;
    const observed = Effect.runPromise(
      AtomRegistry.toStream(subject.registry, subject.state).pipe(
        Stream.filter(
          (result) =>
            Option.getOrUndefined(AsyncResult.value(result))?.preferences[0]
              ?.pinned === true,
        ),
        Stream.take(1),
        Stream.runHead,
      ),
    );
    const command = setFilePreference({
      connection: subject.connection,
      projectId,
    });
    subject.registry.set(command, {
      path: 'README.md',
      flag: 'pinned',
      value: true,
    });
    expect(
      await Effect.runPromise(
        AtomRegistry.getResult(subject.registry, command, {
          suspendOnWaiting: true,
        }),
      ),
    ).toEqual(saved);
    expect(Option.getOrThrow(await observed)._tag).toBe('Success');
    const failed = Effect.runPromise(
      AtomRegistry.toStream(subject.registry, subject.state).pipe(
        Stream.filter(AsyncResult.isFailure),
        Stream.take(1),
        Stream.runHead,
      ),
    );
    held.resolve(Response.json({ preferences: [] }));
    expect(
      Option.getOrThrow(AsyncResult.value(Option.getOrThrow(await failed))),
    ).toEqual(saved);
    expect(pendingRead.readCount()).toBe(2);
  } finally {
    held.resolve(Response.json({ preferences: [] }));
    stop();
  }
});

it('reconnecting refreshes mounted native reads without crossing another credential connection', async () => {
  let firstReads = 0;
  let secondReads = 0;
  const first = fixture(() => {
    firstReads += 1;
    return Promise.resolve(
      Response.json({
        preferences: [
          { path: 'first.md', hidden: false, pinned: firstReads > 1 },
        ],
      }),
    );
  });
  const second = fixture(() => {
    secondReads += 1;
    return Promise.resolve(
      Response.json({
        preferences: [{ path: 'second.md', hidden: true, pinned: false }],
      }),
    );
  });
  const stopFirst = first.registry.mount(first.state);
  const stopSecond = second.registry.mount(second.state);
  try {
    expect((await read(first)).preferences[0]?.pinned).toBe(false);
    expect((await read(second)).preferences[0]?.path).toBe('second.md');
    first.connection.runtime.runSync(
      Reactivity.invalidate([queryKeys.environment(environmentId)]),
    );
    expect((await read(first)).preferences[0]?.pinned).toBe(true);
    expect((await read(second)).preferences[0]?.pinned).toBe(false);
    expect(secondReads).toBe(1);
  } finally {
    stopFirst();
    stopSecond();
  }
});

it('shows queued pin and hide changes immediately and rolls them back on refusal', async () => {
  const held = Promise.withResolvers<Response>();
  const saved = {
    preferences: [{ path: 'notes', pinned: true, hidden: false }],
  };
  const subject = fixture((_, init) =>
    init?.method === 'PUT'
      ? held.promise
      : Promise.resolve(Response.json(saved)),
  );
  const stop = subject.registry.mount(subject.state);
  const command = setFilePreference({
    connection: subject.connection,
    projectId,
  });
  const release = subject.registry.mount(command);
  try {
    expect(await read(subject)).toEqual(saved);
    subject.registry.set(command, {
      path: 'notes',
      flag: 'hidden',
      value: true,
    });
    subject.registry.set(command, {
      path: 'other',
      flag: 'pinned',
      value: true,
    });
    await expect
      .poll(() => subject.registry.get(subject.state))
      .toMatchObject({
        value: {
          preferences: [
            { path: 'notes', pinned: true, hidden: true },
            { path: 'other', pinned: true, hidden: false },
          ],
        },
      });
    held.resolve(new Response(null, { status: 403 }));
    await expect
      .poll(() => subject.registry.get(command))
      .toMatchObject({ _tag: 'Failure', waiting: false });
    await expect
      .poll(() => subject.registry.get(subject.state))
      .toMatchObject({ value: saved });
  } finally {
    held.resolve(Response.json(saved));
    release();
    stop();
  }
});
