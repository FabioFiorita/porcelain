import { expect, it } from '@effect/vitest';
import { Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';
import { makeManagedLan } from './managed-lan.ts';

it.effect.each([
  { status: 'on', listening: true },
  { status: 'paused', listening: false },
  { status: 'failed', listening: false },
  { status: 'off', listening: false },
] as const)(
  'handles a first managed LAN report of $status',
  ({ status, listening }) =>
    Effect.gen(function* () {
      const { statusReporter, lanDisclosure } = yield* makeManagedLan();
      const firstListen = yield* Effect.forkChild(lanDisclosure.firstListen, {
        startImmediately: true,
      });
      yield* statusReporter.report(status);
      expect(yield* lanDisclosure.listeningAtStartup).toBe(listening);
      yield* TestClock.adjust(0);
      expect(firstListen.pollUnsafe() !== undefined).toBe(listening);

      yield* statusReporter.report('on');
      yield* Fiber.join(firstListen);
      expect(yield* lanDisclosure.listeningAtStartup).toBe(listening);
    }),
);

it.effect(
  'settles a failed startup attempt and still reports a later bind',
  () =>
    Effect.gen(function* () {
      const { trackJob, statusReporter, lanDisclosure } =
        yield* makeManagedLan();
      const failure = new Error('Could not open remote routes');
      const job = trackJob({ execute: () => Effect.fail(failure) });
      expect(yield* Effect.flip(job.execute())).toBe(failure);
      expect(yield* lanDisclosure.listeningAtStartup).toBe(false);

      yield* statusReporter.report('on');
      yield* lanDisclosure.firstListen;
      expect(yield* lanDisclosure.listeningAtStartup).toBe(false);
    }),
);
