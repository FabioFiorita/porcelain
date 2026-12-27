import { expect, it } from '@effect/vitest';
import { Context, Data, Duration, Effect, Fiber, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import { TraceRecorder } from '../ports/trace-recorder.ts';
import { failureFields } from './log-fields.ts';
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
  'records every request and its slow spans, and skips fast or handled routine work',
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
        { kind: 'job', name: 'ping-live-clients' },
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
          name: 'request:/api/projects',
          outcome: 'success',
          durationMs: 60,
          error: undefined,
        },
      ]);
    }),
);

it.effect(
  'marks a request that answers a server error or fails as failed',
  () =>
    Effect.gen(function* () {
      const { recorded, layer } = tracing();
      const observability = Context.get(
        yield* Layer.build(layer),
        Observability,
      );
      yield* observability.measure(
        { kind: 'request', name: '/api/files', method: 'GET' },
        Effect.succeed({ status: 500 }),
        (answer) => (answer.status >= 500 ? 'failure' : 'success'),
      );
      yield* observability
        .measure(
          { kind: 'request', name: '/api/status', method: 'GET' },
          Effect.fail(new GitUnavailableError()),
        )
        .pipe(Effect.ignore);
      expect(recorded).toMatchObject([
        { type: 'span', name: 'request:/api/files', outcome: 'failure' },
        {
          type: 'span',
          name: 'request:/api/status',
          outcome: 'failure',
          error: 'GitUnavailableError',
        },
      ]);
    }),
);

it.effect('records warnings, not routine info, with credentials redacted', () =>
  Effect.gen(function* () {
    const { recorded, layer } = tracing();
    const observability = Context.get(yield* Layer.build(layer), Observability);
    yield* observability.measure(
      { kind: 'job', name: 'ping-live-clients' },
      Effect.logInfo('Repository availability changed').pipe(
        Effect.andThen(Effect.logWarning('Retiring live update connection')),
        Effect.annotateLogs({
          reason: 'missed-pong',
          ticket: 'abc',
          detail: 'sent pcd_secretvalue',
        }),
      ),
    );
    expect(recorded.filter((entry) => entry.type === 'log')).toMatchObject([
      {
        level: 'WARN',
        message: 'Retiring live update connection',
        annotations: {
          reason: 'missed-pong',
          ticket: '<redacted>',
          detail: 'sent <redacted>',
        },
      },
    ]);
  }),
);

it.effect('keeps why an operation failed but hides its credentials', () =>
  Effect.gen(function* () {
    const { recorded, layer } = tracing();
    const context = yield* Layer.build(layer);
    const remote = 'https://someone:hunter2@example.com/team/app.git';
    yield* Effect.logError('Porcelain operation failed').pipe(
      Effect.annotateLogs(
        failureFields({
          kind: 'job',
          job: 'fetch',
          error: new Error(`Could not read ${remote}`, {
            cause: new Error(
              'Refused ghp_abc123 with Authorization: Bearer ey.ab.cd at /pair#c=pair-code&e=home',
            ),
          }),
        }),
      ),
      Effect.provideContext(context),
    );
    const logged = JSON.stringify(recorded);
    expect(logged).toContain(
      'Could not read https://<redacted>@example.com/team/app.git',
    );
    expect(logged).toContain(
      'Refused <redacted> with Authorization: Bearer <redacted> at /pair#c=<redacted>&e=home',
    );
  }),
);
