import { Context, Effect, Layer } from 'effect';
import { WalkthroughStore } from '../ports/walkthrough-store.ts';
import { defaultCheckoutPulls } from '../rules/default-checkout-pulls.ts';
import type {
  DefaultCheckout,
  ListedPullRequest,
} from '../models/default-checkout.ts';
export class RecordWalkthroughPullRequestsService extends Context.Service<
  RecordWalkthroughPullRequestsService,
  {
    readonly execute: (input: {
      projectId: string;
      defaultCheckout: DefaultCheckout | undefined;
      everyOpen: boolean;
      pulls: readonly ListedPullRequest[];
    }) => Effect.Effect<{
      titlesChanged: boolean;
      walkthroughsDeleted: boolean;
    }>;
  }
>()('@porcelain/walkthroughs/RecordWalkthroughPullRequestsService') {
  static readonly layer = Layer.effect(
    RecordWalkthroughPullRequestsService,
    Effect.gen(function* () {
      const store = yield* WalkthroughStore;
      return {
        execute: Effect.fn('RecordWalkthroughPullRequestsService.execute')(
          function* (input: {
            projectId: string;
            defaultCheckout: DefaultCheckout | undefined;
            everyOpen: boolean;
            pulls: readonly ListedPullRequest[];
          }) {
            const { titles, isClosed } = defaultCheckoutPulls(
              input.pulls,
              input.defaultCheckout,
              input.everyOpen,
            );
            const titlesChanged = yield* store.cachePullRequests(
              input.projectId,
              titles,
            );
            return {
              titlesChanged,
              walkthroughsDeleted:
                input.defaultCheckout !== undefined &&
                (yield* store.deleteClosedPullRequestRuns(
                  input.defaultCheckout.worktreeId,
                  isClosed,
                )),
            };
          },
        ),
      };
    }),
  );
}
