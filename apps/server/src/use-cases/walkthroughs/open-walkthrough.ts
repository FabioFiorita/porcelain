import { Context, Effect, Layer } from 'effect';
import type { WalkthroughConversationParams } from '@porcelain/contracts/walkthroughs';
import { OpenWalkthroughService } from '@porcelain/walkthroughs/services';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';

export class OpenWalkthroughUseCase extends Context.Service<
  OpenWalkthroughUseCase,
  {
    readonly execute: (
      input: WalkthroughConversationParams,
    ) => Effect.Effect<boolean, WorktreeAccessFailure>;
  }
>()('@porcelain/server/OpenWalkthroughUseCase') {
  static readonly layer = Layer.effect(
    OpenWalkthroughUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const open = yield* OpenWalkthroughService;
      const events = yield* EventPublisher;
      return {
        execute: Effect.fn('OpenWalkthroughUseCase.execute')(function* (input) {
          const changed = yield* access.write(input.worktreeId, () =>
            open.execute(input),
          );
          if (changed) yield* events.inventoryChanged();
          return changed;
        }),
      };
    }),
  );
}
