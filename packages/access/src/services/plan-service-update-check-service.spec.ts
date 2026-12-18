import { Clock, Effect } from 'effect';
import { TestClock } from 'effect/testing';
import { expect, it } from 'vite-plus/test';
import { ServiceUpdateCheckOptions } from '../ports/service-update-check-options.ts';
import { PlanServiceUpdateCheckService } from './plan-service-update-check-service.ts';

it('accepts a ten-minute-old answer for an automatic check and none for a check a person asked for', async () => {
  const plans = await Effect.runPromise(
    Effect.gen(function* () {
      yield* TestClock.setTime(Date.parse('2026-12-18T12:10:00.000Z'));
      const plan = yield* PlanServiceUpdateCheckService.pipe(
        Effect.provide(PlanServiceUpdateCheckService.layer),
        Effect.provideService(ServiceUpdateCheckOptions, {
          latestVersionTtlMs: 600_000,
        }),
        Effect.provideService(Clock.Clock, yield* Clock.Clock),
      );
      return {
        automatic: yield* plan.execute({ refresh: false }),
        asked: yield* plan.execute({ refresh: true }),
      };
    }).pipe(Effect.provide(TestClock.layer())),
  );
  expect(plans).toEqual({
    automatic: {
      now: '2026-12-18T12:10:00.000Z',
      staleBefore: '2026-12-18T12:00:00.000Z',
    },
    asked: {
      now: '2026-12-18T12:10:00.000Z',
      staleBefore: '2026-12-18T12:10:00.000Z',
    },
  });
});
