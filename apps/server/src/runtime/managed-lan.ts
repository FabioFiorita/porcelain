import { Deferred, Effect } from 'effect';
import type { RouteState } from '@porcelain/access/models';
import type { JobRunner } from '../ports/job-runner.ts';

export const makeManagedLan = Effect.fn('makeManagedLan')(function* () {
  const listeningAtStartup = yield* Deferred.make<boolean>();
  const firstListen = yield* Deferred.make<void>();
  const report = Effect.fn('ManagedLanStatusReporter.report')(function* (
    status: RouteState['kind'],
  ) {
    const listening = status === 'on';
    if (listening) yield* Deferred.succeed(firstListen, undefined);
    yield* Deferred.succeed(listeningAtStartup, listening);
  });
  return {
    statusReporter: { report },
    lanDisclosure: {
      listeningAtStartup: Deferred.await(listeningAtStartup),
      firstListen: Deferred.await(firstListen),
    },
    trackJob: <E>(job: JobRunner<E>): JobRunner<E> => ({
      execute: Effect.fn('ManagedLan.trackJob.execute')(() =>
        job.execute().pipe(Effect.onError(() => report('failed'))),
      ),
    }),
  };
});
