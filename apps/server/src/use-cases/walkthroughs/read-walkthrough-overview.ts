import { Context, Effect, Layer } from 'effect';
import type { WorktreeParams } from '@porcelain/contracts/shared';
import type { WalkthroughOverview } from '@porcelain/contracts/walkthroughs';
import type { GitIoFailure } from '@porcelain/git/errors';
import {
  OverviewStore,
  WalkthroughHeadReader,
} from '@porcelain/walkthroughs/ports';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

export class ReadWalkthroughOverviewUseCase extends Context.Service<
  ReadWalkthroughOverviewUseCase,
  {
    readonly execute: (
      input: WorktreeParams,
    ) => Effect.Effect<
      WalkthroughOverview,
      WorktreeAccessFailure | GitIoFailure
    >;
  }
>()('@porcelain/server/ReadWalkthroughOverviewUseCase') {
  static readonly layer = Layer.effect(
    ReadWalkthroughOverviewUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const heads = yield* WalkthroughHeadReader;
      const store = yield* OverviewStore;
      return {
        execute: Effect.fn('ReadWalkthroughOverviewUseCase.execute')(
          function* ({ worktreeId }) {
            const { branch } = yield* access.read(worktreeId, () =>
              heads.read({ worktreeId }),
            );
            return yield* store.read({ worktreeId, branch });
          },
        ),
      };
    }),
  );
}
