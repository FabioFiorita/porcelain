import { Context, Effect, Layer } from 'effect';
import type {
  WalkthroughPage,
  WalkthroughPageParams,
} from '@porcelain/contracts/walkthroughs';
import type { OverviewNotFoundError } from '@porcelain/walkthroughs/errors';
import { ReadOverviewPageService } from '@porcelain/walkthroughs/services';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

export class ReadWalkthroughPageUseCase extends Context.Service<
  ReadWalkthroughPageUseCase,
  {
    readonly execute: (
      input: WalkthroughPageParams,
    ) => Effect.Effect<
      WalkthroughPage,
      WorktreeAccessFailure | OverviewNotFoundError
    >;
  }
>()('@porcelain/server/ReadWalkthroughPageUseCase') {
  static readonly layer = Layer.effect(
    ReadWalkthroughPageUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const page = yield* ReadOverviewPageService;
      return {
        execute: Effect.fn('ReadWalkthroughPageUseCase.execute')((input) =>
          access.read(input.worktreeId, () => page.execute(input)),
        ),
      };
    }),
  );
}
