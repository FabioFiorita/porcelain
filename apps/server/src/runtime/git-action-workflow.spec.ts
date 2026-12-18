import { Context, Deferred, Effect, Exit, Fiber, Layer } from 'effect';
import { expect, it } from '@effect/vitest';
import { RunQueuedGitActionUseCasePort } from '../ports/run-queued-git-action-use-case-port.ts';
import { GitActionWorkflow } from './git-action-workflow.ts';

const input = {
  requestId: '8d349263-380b-4f05-946c-09f8220e5c93',
  acceptedAt: '2026-10-05T05:00:00.000Z',
};

const fixture = Effect.fn(function* () {
  const started = yield* Deferred.make<void>();
  const aborted = yield* Deferred.make<void>();
  const release = yield* Deferred.make<void>();
  const settled = yield* Deferred.make<void>();
  const order: string[] = [];
  let calls = 0;
  let aborts = 0;
  const ports = Layer.succeed(RunQueuedGitActionUseCasePort, {
    execute: () =>
      Effect.gen(function* () {
        calls += 1;
        yield* Deferred.succeed(started, undefined);
        yield* Deferred.await(release).pipe(
          Effect.onInterrupt(() =>
            Effect.gen(function* () {
              aborts += 1;
              yield* Deferred.succeed(aborted, undefined);
              yield* Deferred.await(release);
            }),
          ),
          Effect.ensuring(
            Effect.gen(function* () {
              order.push('cleanup');
              order.push('settled');
              yield* Deferred.succeed(settled, undefined);
            }),
          ),
        );
      }),
  });
  const context = yield* Layer.build(
    GitActionWorkflow.layer.pipe(Layer.provide(ports)),
  );
  return {
    workflow: Context.get(context, GitActionWorkflow),
    started,
    aborted,
    release,
    settled,
    order,
    calls: () => calls,
    aborts: () => aborts,
  };
});

it.effect(
  'keeps accepted workflow execution alive when the requesting caller disconnects',
  () =>
    Effect.gen(function* () {
      const test = yield* fixture();
      const caller = yield* Effect.forkChild(
        test.workflow.execute(input).pipe(Effect.andThen(Effect.never)),
      );
      yield* Deferred.await(test.started);
      yield* Fiber.interrupt(caller);
      expect(Exit.hasInterrupts(yield* Fiber.await(caller))).toBe(true);
      expect(test.calls()).toBe(1);
      expect(test.aborts()).toBe(0);
      expect(test.order).toEqual([]);
      yield* Deferred.succeed(test.release, undefined);
      yield* Deferred.await(test.settled);
      expect(test.order).toEqual(['cleanup', 'settled']);
    }),
);

it.effect(
  'stops the owned workflow and waits for cleanup before returning',
  () =>
    Effect.gen(function* () {
      const test = yield* fixture();
      yield* test.workflow.execute(input);
      yield* Deferred.await(test.started);
      const stopping = yield* Effect.forkChild(test.workflow.stop());
      yield* Deferred.await(test.aborted);
      expect(stopping.pollUnsafe()).toBeUndefined();
      expect(test.order).toEqual([]);
      yield* Deferred.succeed(test.release, undefined);
      yield* Fiber.join(stopping);
      expect(test.calls()).toBe(1);
      expect(test.aborts()).toBe(1);
      expect(test.order).toEqual(['cleanup', 'settled']);
      expect(
        Exit.isFailure(yield* Effect.exit(test.workflow.execute(input))),
      ).toBe(true);
    }),
);
