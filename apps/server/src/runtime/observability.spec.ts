import { expect, it } from '@effect/vitest';
import { Context, Data, Duration, Effect, Fiber, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import { TraceRecorder } from '../ports/trace-recorder.ts';
import { Observability } from './observability.ts';
import type { TraceEntry } from './trace-entry.ts';

class GitUnavailableError extends Data.TaggedError('GitUnavailableError') {}

function tracing() {
  const recorded: TraceEntry[] = [];
  const layer = Observability.layer.pipe(
    Layer.provide(
      Layer.succeed(TraceRecorder, {
        record: (entry) => {
          recorded.push(entry);
        },
      }),
    ),
  );
  return { recorded, layer };
}

it.effect(
  'records every request with its slow and failed spans, and skips fast routine work',
  () =>
    Effect.gen(function* () {
      const { recorded, layer } = tracing();
      const observability = Context.get(
        yield* Layer.build(layer),
        Observability,
      );
      const work = Effect.gen(function* () {
        yield* Effect.void.pipe(Effect.withSpan('Fast.read'));
        yield* Effect.sleep(Duration.millis(60)).pipe(
          Effect.withSpan('Slow.read'),
        );
        yield* Effect.fail(new GitUnavailableError()).pipe(
          Effect.withSpan('Git.status'),
          Effect.ignore,
        );
      });
      const fiber = yield* Effect.forkChild(
        observability.measure(
          { kind: 'request', name: '/api/projects', method: 'GET' },
          work,
        ),
      );
      yield* TestClock.adjust(Duration.millis(60));
      yield* observability.measure(
        { kind: 'job', name: 'heartbeat' },
        Effect.void,
      );
      yield* Fiber.await(fiber);
      const spans = recorded.flatMap((entry) =>
        entry.type === 'span'
          ? [
              {
                name: entry.name,
                outcome: entry.outcome,
                durationMs: entry.durationMs,
                error: entry.error,
              },
            ]
          : [],
      );
      expect(spans).toEqual([
        {
          name: 'Slow.read',
          outcome: 'success',
          durationMs: 60,
          error: undefined,
        },
        {
          name: 'Git.status',
          outcome: 'failure',
          durationMs: 0,
          error: 'GitUnavailableError',
        },
        {
          name: 'request:/api/projects',
          outcome: 'success',
          durationMs: 60,
          error: undefined,
        },
      ]);
    }),
);

it.effect('marks a request answered with a server error as failed', () =>
  Effect.gen(function* () {
    const { recorded, layer } = tracing();
    const observability = Context.get(yield* Layer.build(layer), Observability);
    yield* observability.measure(
      { kind: 'request', name: '/api/files', method: 'GET' },
      Effect.succeed({ status: 500 }),
      (answer) => (answer.status >= 500 ? 'failure' : 'success'),
    );
    expect(recorded).toMatchObject([
      { type: 'span', name: 'request:/api/files', outcome: 'failure' },
    ]);
  }),
);

it.effect('records warnings with credentials redacted', () =>
  Effect.gen(function* () {
    const { recorded, layer } = tracing();
    const observability = Context.get(yield* Layer.build(layer), Observability);
    yield* observability.measure(
      { kind: 'job', name: 'heartbeat' },
      Effect.logWarning('Retiring live update connection').pipe(
        Effect.annotateLogs({
          reason: 'missed-pong',
          ticket: 'abc',
          detail: 'sent pcd_secretvalue',
        }),
      ),
    );
    expect(recorded.find((entry) => entry.type === 'log')).toMatchObject({
      level: 'WARN',
      message: 'Retiring live update connection',
      annotations: {
        reason: 'missed-pong',
        ticket: '<redacted>',
        detail: 'sent <redacted>',
      },
    });
  }),
);
