import { Context, Effect, Layer } from 'effect';
import type { WorktreeParams } from '@porcelain/contracts/shared';
import type {
  RemoveOverviewQuery,
  WalkthroughOverview,
  WorktreePathQuery,
} from '@porcelain/contracts/walkthroughs';
import type { GitIoFailure } from '@porcelain/git/errors';
import {
  OverviewStore,
  WalkthroughHeadReader,
} from '@porcelain/walkthroughs/ports';
import { AnnounceWalkthroughUseCasePort } from '../../ports/announce-walkthrough-use-case-port.ts';
import { ClaimCheckQueue } from '../../ports/claim-check-queue.ts';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { makeWorktreeAtPath } from '../../runtime/worktree-at-path.ts';

export class RemoveWalkthroughOverviewUseCase extends Context.Service<
  RemoveWalkthroughOverviewUseCase,
  {
    readonly execute: (
      input: (WorktreeParams | WorktreePathQuery) & RemoveOverviewQuery,
    ) => Effect.Effect<
      WalkthroughOverview,
      WorktreeAccessFailure | GitIoFailure
    >;
  }
>()('@porcelain/server/RemoveWalkthroughOverviewUseCase') {
  static readonly layer = Layer.effect(
    RemoveWalkthroughOverviewUseCase,
    Effect.gen(function* () {
      const worktreeAtPath = yield* makeWorktreeAtPath;
      const access = yield* WorktreeAccess;
      const heads = yield* WalkthroughHeadReader;
      const store = yield* OverviewStore;
      const checks = yield* ClaimCheckQueue;
      const events = yield* AnnounceWalkthroughUseCasePort;
      return {
        execute: Effect.fn('RemoveWalkthroughOverviewUseCase.execute')(
          function* (input) {
            const worktreeId =
              'path' in input
                ? yield* worktreeAtPath(input.path)
                : input.worktreeId;
            const at = yield* access.write(worktreeId, () =>
              Effect.gen(function* () {
                const { branch } = yield* heads.read({ worktreeId });
                yield* store.remove({ worktreeId, branch }, input.part);
                return { worktreeId, branch };
              }),
            );
            if (input.part !== 'page') yield* checks.cancel(at);
            yield* events.execute({ worktreeId });
            return yield* store.read(at);
          },
        ),
      };
    }),
  );
}
