import {
  Context,
  Effect,
  Exit,
  FiberMap,
  Layer,
  Scope,
  Semaphore,
} from 'effect';
import { OverviewStore } from '@porcelain/walkthroughs/ports';
import { CheckClaimsService } from '@porcelain/walkthroughs/services';
import { AnnounceWalkthroughUseCasePort } from '../ports/announce-walkthrough-use-case-port.ts';
import { ClaimCheckQueue } from '../ports/claim-check-queue.ts';

const CHECKED_AT_ONCE = 2;

const keyOf = ({
  worktreeId,
  branch = '',
}: Parameters<ClaimCheckQueue['cancel']>[0]) => `${worktreeId}\0${branch}`;

export class ClaimCheckWorkflow extends Context.Service<
  ClaimCheckWorkflow,
  {
    readonly recover: () => Effect.Effect<void>;
    readonly stop: () => Effect.Effect<void>;
  }
>()('@porcelain/server/ClaimCheckWorkflow') {
  static readonly layer = Layer.effectContext(
    Effect.gen(function* () {
      const store = yield* OverviewStore;
      const check = yield* CheckClaimsService;
      const events = yield* AnnounceWalkthroughUseCasePort;
      const checking = yield* Semaphore.make(CHECKED_AT_ONCE);
      const scope = yield* Scope.make();
      const checks = yield* FiberMap.make<string>().pipe(Scope.provide(scope));
      const stop = Effect.fn('ClaimCheckWorkflow.stop')(() =>
        Scope.close(scope, Exit.void),
      );
      yield* Effect.addFinalizer(() => stop());
      const execute = Effect.fn('ClaimCheckWorkflow.execute')(
        (input: Parameters<ClaimCheckQueue['execute']>[0]) =>
          FiberMap.run(
            checks,
            keyOf(input),
            checking
              .withPermit(check.execute(input))
              .pipe(
                Effect.ensuring(
                  events.execute({ worktreeId: input.worktreeId }),
                ),
              ),
          ).pipe(Effect.asVoid),
      );
      const cancel = Effect.fn('ClaimCheckWorkflow.cancel')(
        (at: Parameters<ClaimCheckQueue['cancel']>[0]) =>
          FiberMap.remove(checks, keyOf(at)),
      );
      const recover = Effect.fn('ClaimCheckWorkflow.recover')(function* () {
        const interrupted = yield* store.failChecking({
          kind: 'other',
          message: 'Porcelain stopped during this check.',
        });
        for (const worktreeId of interrupted)
          yield* events.execute({ worktreeId });
      });
      return Context.make(ClaimCheckWorkflow, { recover, stop }).pipe(
        Context.add(ClaimCheckQueue, { execute, cancel }),
      );
    }),
  );
}
