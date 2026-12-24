import { Context, Effect, Layer } from 'effect';
import { WalkthroughStore } from '../ports/walkthrough-store.ts';

export class OpenWalkthroughService extends Context.Service<
  OpenWalkthroughService,
  {
    readonly execute: (input: {
      worktreeId: string;
      runId: string;
    }) => Effect.Effect<boolean>;
  }
>()('@porcelain/walkthroughs/OpenWalkthroughService') {
  static readonly layer = Layer.effect(
    OpenWalkthroughService,
    Effect.gen(function* () {
      const store = yield* WalkthroughStore;
      return {
        execute: Effect.fn('OpenWalkthroughService.execute')((input) =>
          store.markOpened(input.worktreeId, input.runId),
        ),
      };
    }),
  );
}
