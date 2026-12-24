import { readReviewedFiles } from '@porcelain/client/changes';
import type {
  ReviewedInput,
  ReviewRange,
} from '@porcelain/client/changes/rules';
import {
  createWorktreeConnection,
  type Transport,
} from '@porcelain/client/transport';
import { Effect, Layer, Option, Schema, Stream } from 'effect';
import { AsyncResult, AtomRegistry, type Atom } from 'effect/reactivity';
import { afterEach, expect, it } from 'vite-plus/test';
import { reviewedCommand, type ReviewedOutcome } from './reviewed.ts';

const scope = { projectId: 'project', worktreeId: '0'.repeat(32) };
const fingerprint = 'a'.repeat(64);
const kept = {
  path: 'kept.md',
  fingerprint,
  reviewedAt: '2026-10-03T10:00:00.000Z',
};
const confirmed = { worktreeId: scope.worktreeId, marks: [kept] };
const owned: {
  close: () => Promise<void>;
  registry: AtomRegistry.AtomRegistry;
}[] = [];
function fixture(
  transport: Transport,
  range: ReviewRange = { kind: 'worktree' },
  timeoutMs = 10_000,
) {
  const lifetime = createWorktreeConnection(
    {
      environmentId: 'environment',
      timeoutMs,
      transport,
    },
    undefined,
    Layer.empty,
  );
  const registry = AtomRegistry.make();
  owned.push({ close: lifetime.close, registry });
  return {
    ...lifetime,
    registry,
    state: readReviewedFiles({ scope, connection: lifetime.connection, range }),
    command: reviewedCommand({
      scope,
      connection: lifetime.connection,
      range,
    }),
  };
}
function read<A, E>(
  subject: { registry: AtomRegistry.AtomRegistry },
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
) {
  return Effect.runPromise(
    AtomRegistry.getResult(subject.registry, atom, { suspendOnWaiting: true }),
  );
}
function change(subject: ReturnType<typeof fixture>, input: ReviewedInput) {
  return new Promise<ReviewedOutcome>((settled) => {
    subject.registry.set(subject.command, { ...input, settled });
  });
}
function mark(subject: ReturnType<typeof fixture>, ...paths: string[]) {
  return change(subject, {
    kind: 'mark',
    entries: paths.map((path) => ({
      path,
      fingerprint,
      reviewStatus: 'unreviewed',
    })),
  });
}
function sent(init: RequestInit | undefined) {
  const { files = [], paths = [] } = body(init);
  return `${init?.method} ${[...files.map((file) => file.path), ...paths].join(' ')}`;
}
function shown(subject: ReturnType<typeof fixture>, paths: readonly string[]) {
  return Effect.runPromise(
    AtomRegistry.toStream(subject.registry, subject.state).pipe(
      Stream.filter(
        (result) =>
          JSON.stringify(
            Option.getOrUndefined(AsyncResult.value(result))?.marks.map(
              (mark) => mark.path,
            ),
          ) === JSON.stringify(paths),
      ),
      Stream.take(1),
      Stream.runHead,
    ),
  );
}
afterEach(async () => {
  for (const subject of owned) {
    subject.registry.dispose();
    await subject.close();
  }
  owned.length = 0;
});

it('shows marks at once, sends the ones made meanwhile together, and keeps them when an earlier one is refused', async () => {
  const held = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  const writes: string[] = [];
  const saved = (paths: readonly string[]) => ({
    ...confirmed,
    marks: [kept, ...paths.map((path) => ({ ...kept, path }))],
  });
  let marks = confirmed;
  const subject = fixture((_, init) => {
    if (init?.method !== 'PUT') return Promise.resolve(Response.json(marks));
    writes.push(sent(init));
    if (writes.length === 1) {
      started.resolve();
      return held.promise;
    }
    marks = saved(['second.md', 'third.md']);
    return Promise.resolve(
      Response.json({ ...marks, marked: [], conflicts: [] }),
    );
  });
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    const outcomes = [mark(subject, 'first.md')];
    await started.promise;
    outcomes.push(mark(subject, 'second.md'), mark(subject, 'third.md'));
    await shown(subject, ['kept.md', 'first.md', 'second.md', 'third.md']);
    const rebased = shown(subject, ['kept.md', 'second.md', 'third.md']);
    held.resolve(
      Response.json({
        ...confirmed,
        marked: [],
        conflicts: [{ path: 'first.md', reason: 'stale' }],
      }),
    );
    await rebased;
    const [first, second, third] = await Promise.all(outcomes);
    expect(first?.refusal?.description).toBe(
      'first.md changed since it was shown.',
    );
    expect([second?.refusal, third?.refusal]).toEqual([undefined, undefined]);
    expect(writes).toEqual(['PUT first.md', 'PUT second.md third.md']);
  } finally {
    held.resolve(Response.json(confirmed));
    stop();
  }
});

it('ends in the last state chosen when a file is marked, unmarked and marked again', async () => {
  const held = Promise.withResolvers<void>();
  const writes: string[] = [];
  let marks = confirmed;
  const subject = fixture(async (_, init) => {
    if (init?.method === 'GET') return Response.json(marks);
    writes.push(sent(init));
    await held.promise;
    marks =
      init?.method === 'PUT'
        ? { ...confirmed, marks: [kept, { ...kept, path: 'file.md' }] }
        : confirmed;
    return Response.json({ ...marks, marked: [], conflicts: [] });
  });
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    const outcomes = [mark(subject, 'file.md')];
    await shown(subject, ['kept.md', 'file.md']);
    outcomes.push(change(subject, { kind: 'unmark', paths: ['file.md'] }));
    await shown(subject, ['kept.md']);
    outcomes.push(mark(subject, 'file.md'));
    await shown(subject, ['kept.md', 'file.md']);
    outcomes.push(change(subject, { kind: 'unmark', paths: ['file.md'] }));
    held.resolve();
    const settled = await Promise.all(outcomes);
    expect(settled.map((outcome) => outcome.refusal)).toEqual(
      outcomes.map(() => undefined),
    );
    expect(writes).toEqual(['PUT file.md', 'DELETE file.md']);
    expect(await read(subject, subject.state)).toEqual(confirmed);
  } finally {
    held.resolve();
    stop();
  }
});

it('puts a mark back and says why when the server cannot be reached', async () => {
  const subject = fixture((_, init) =>
    init?.method === 'PUT'
      ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve(Response.json(confirmed)),
  );
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    const { refusal } = await mark(subject, 'lost.md');
    expect(refusal?.description).toBe('Could not reach Porcelain.');
    expect(
      Option.getOrThrow(
        AsyncResult.value(Option.getOrThrow(await shown(subject, ['kept.md']))),
      ),
    ).toEqual(confirmed);
  } finally {
    stop();
  }
});

it('says when the server did not answer in time, and still sends the mark made meanwhile', async () => {
  const writes: string[] = [];
  const subject = fixture(
    (_, init) => {
      if (init?.method === 'GET')
        return Promise.resolve(Response.json(confirmed));
      writes.push(sent(init));
      return writes.length === 1
        ? new Promise<Response>(() => {})
        : Promise.resolve(
            Response.json({ ...confirmed, marked: [], conflicts: [] }),
          );
    },
    undefined,
    200,
  );
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    const silent = mark(subject, 'silent.md');
    await expect.poll(() => writes).toEqual(['PUT silent.md']);
    const next = mark(subject, 'next.md');
    expect((await silent).refusal?.description).toBe(
      'Porcelain did not answer in time.',
    );
    expect((await next).refusal).toBeUndefined();
    expect(writes).toEqual(['PUT silent.md', 'PUT next.md']);
  } finally {
    stop();
  }
});

it('saves every mark after the person leaves the worktree', async () => {
  const held = Promise.withResolvers<void>();
  const writes: string[] = [];
  const subject = fixture(async (_, init) => {
    if (init?.method === 'GET') return Response.json(confirmed);
    writes.push(sent(init));
    await held.promise;
    return init?.signal?.aborted
      ? Promise.reject(new Error('Aborted'))
      : Response.json({ ...confirmed, marked: [], conflicts: [] });
  });
  const stops = [
    subject.registry.mount(subject.state),
    subject.registry.mount(subject.command),
  ];
  await read(subject, subject.state);
  const outcomes = [mark(subject, 'first.md')];
  await expect.poll(() => writes).toEqual(['PUT first.md']);
  outcomes.push(mark(subject, 'second.md'));
  await shown(subject, ['kept.md', 'first.md', 'second.md']);
  for (const stop of stops) stop();
  await expect
    .poll(() => subject.registry.getNodes().has(subject.state))
    .toBe(false);
  held.resolve();
  expect((await Promise.all(outcomes)).map(({ refusal }) => refusal)).toEqual([
    undefined,
    undefined,
  ]);
  expect(writes).toEqual(['PUT first.md', 'PUT second.md']);
});

it('never publishes a mark answered after the connection closed', async () => {
  const held = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  const subject = fixture((_, init) => {
    if (init?.method === 'PUT') {
      started.resolve();
      return held.promise;
    }
    return Promise.resolve(Response.json(confirmed));
  });
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    void mark(subject, 'late.md');
    await started.promise;
    await shown(subject, ['kept.md', 'late.md']);
    const rolledBack = shown(subject, ['kept.md']);
    void subject.close();
    held.resolve(
      Response.json({
        ...confirmed,
        marks: [kept, { ...kept, path: 'late.md' }],
        marked: ['late.md'],
        conflicts: [],
      }),
    );
    expect(
      Option.getOrThrow(AsyncResult.value(Option.getOrThrow(await rolledBack))),
    ).toEqual(confirmed);
  } finally {
    held.resolve(Response.json(confirmed));
    stop();
  }
});

it('closes the connection at once while one mark is unanswered and another waits', async () => {
  const writes: string[] = [];
  const subject = fixture((_, init) => {
    if (init?.method === 'GET')
      return Promise.resolve(Response.json(confirmed));
    writes.push(sent(init));
    return new Promise<Response>(() => {});
  });
  const stop = subject.registry.mount(subject.state);
  try {
    await read(subject, subject.state);
    void mark(subject, 'first.md');
    await expect.poll(() => writes).toEqual(['PUT first.md']);
    void mark(subject, 'second.md');
    await shown(subject, ['kept.md', 'first.md', 'second.md']);
    let closed = false;
    void subject.close().then(() => {
      closed = true;
    });
    await expect.poll(() => closed, { timeout: 2_000 }).toBe(true);
    expect(writes).toEqual(['PUT first.md']);
  } finally {
    stop();
  }
});

function body(init: RequestInit | undefined) {
  if (!(init?.body instanceof Uint8Array))
    throw new Error('Expected request bytes');
  return Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        files: Schema.optional(
          Schema.Array(
            Schema.Struct({ path: Schema.String, fingerprint: Schema.String }),
          ),
        ),
        paths: Schema.optional(Schema.Array(Schema.String)),
      }),
    ),
  )(new TextDecoder().decode(init.body));
}
function bulkFixture(
  answer: (
    files: readonly { path: string; fingerprint: string }[],
    number: number,
  ) => Response,
) {
  const requests: {
    path: string;
    files: readonly { path: string; fingerprint: string }[];
  }[] = [];
  const subject = fixture((path, init) => {
    if (init?.method === 'GET')
      return Promise.resolve(Response.json(confirmed));
    const { files = [] } = body(init);
    requests.push({ path, files });
    return Promise.resolve(answer(files, requests.length));
  });
  subject.registry.mount(subject.state);
  return { ...subject, requests };
}
const entries = Array.from({ length: 2001 }, (_, number) => ({
  path: `file-${number}`,
  fingerprint,
  reviewStatus: 'unreviewed' as const,
}));
it('chunks bulk marks at the wire limit and reports partial conflicts without losing later marks', async () => {
  const subject = bulkFixture((files, number) =>
    Response.json({
      worktreeId: scope.worktreeId,
      marks: [],
      marked: files
        .filter((file) => file.path !== 'file-1')
        .map((file) => file.path),
      conflicts: number === 1 ? [{ path: 'file-1', reason: 'stale' }] : [],
    }),
  );
  const { report } = await change(subject, { kind: 'mark', entries });
  expect(subject.requests.map((request) => request.files.length)).toEqual([
    2000, 1,
  ]);
  expect(subject.requests[1]?.files).toEqual([
    { path: 'file-2000', fingerprint },
  ]);
  expect(report?.marked).toHaveLength(2000);
  expect(report?.failed).toEqual([
    {
      path: 'file-1',
      message: 'file-1 changed since it was shown.',
    },
  ]);
  expect(report?.skipped).toEqual([]);
});
it('stops a bulk operation after its first refused chunk', async () => {
  const subject = bulkFixture(() =>
    Response.json(
      { statusCode: 403, error: 'Forbidden', message: 'Review refused' },
      { status: 403 },
    ),
  );
  expect((await change(subject, { kind: 'mark', entries })).refusal).toEqual({
    title: 'Could not update review',
    description: 'The review could not be saved.',
    type: 'error',
  });
  expect(subject.requests.map((request) => request.files.length)).toEqual([
    2000,
  ]);
});
it('uses the selected branch for reads and unmarks, its declared base for marks, and one read owner across base choices', async () => {
  const requests: { path: string; method: string; body: unknown }[] = [];
  const range: ReviewRange = {
    kind: 'branch',
    base: 'refs/heads/main',
    branch: 'refs/heads/topic',
  };
  const subject = fixture((path, init) => {
    const bytes = init?.body;
    requests.push({
      path,
      method: init?.method ?? 'GET',
      body:
        bytes instanceof Uint8Array
          ? JSON.parse(new TextDecoder().decode(bytes))
          : null,
    });
    return Promise.resolve(
      Response.json({
        worktreeId: scope.worktreeId,
        marks: [],
        marked: [],
        conflicts: [],
      }),
    );
  }, range);
  const otherBase: ReviewRange = { ...range, base: 'refs/heads/other' };
  expect(subject.state).toBe(
    readReviewedFiles({
      scope,
      connection: subject.connection,
      range: otherBase,
    }),
  );
  subject.registry.mount(subject.state);
  await read(subject, subject.state);
  await change(subject, { kind: 'unmark', paths: ['README.md'] });
  await mark(subject, 'README.md');
  expect(requests[0]?.path).toBe(
    `/api/worktrees/${scope.worktreeId}/reviewed?scope=branch&branch=refs%2Fheads%2Ftopic`,
  );
  expect(requests.filter((request) => request.method !== 'GET')).toEqual([
    {
      path: `/api/worktrees/${scope.worktreeId}/reviewed-bulk`,
      method: 'DELETE',
      body: {
        paths: ['README.md'],
        scope: 'branch',
        branch: 'refs/heads/topic',
      },
    },
    {
      path: `/api/worktrees/${scope.worktreeId}/reviewed-bulk`,
      method: 'PUT',
      body: {
        files: [{ path: 'README.md', fingerprint }],
        scope: 'branch',
        base: 'refs/heads/main',
      },
    },
  ]);
});
