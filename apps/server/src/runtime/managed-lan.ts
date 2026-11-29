import { Deferred, Effect } from 'effect';
import type { RouteState } from '@porcelain/access/models';
import type { JobRunner } from '../ports/job-runner.ts';

export const makeManagedLan = Effect.fn('makeManagedLan')(function* () {
  const firstStatus = yield* Deferred.make<boolean>();
  const firstListening = yield* Deferred.make<void>();
  return {
    initiallyListening: Deferred.await(firstStatus),
    listening: Deferred.await(firstListening),
    report: Effect.fn('ManagedLan.report')(function* (
      status: RouteState['kind'],
    ) {
      if (status === 'on') yield* Deferred.succeed(firstListening, undefined);
      yield* Deferred.succeed(firstStatus, status === 'on');
    }),
    trackJob: <E>(job: JobRunner<E>): JobRunner<E> => ({
      execute: Effect.fn('ManagedLan.trackJob.execute')(() =>
        job
          .execute()
          .pipe(Effect.onError(() => Deferred.succeed(firstStatus, false))),
      ),
    }),
  };
});
