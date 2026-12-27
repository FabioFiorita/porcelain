import { Context, Effect, Layer } from 'effect';
import { OverviewNotFoundError } from '../errors/overview-not-found-error.ts';
import type { WalkthroughOverview } from '../models/overview.ts';
import { OverviewStore } from '../ports/overview-store.ts';

export class BeginClaimCheckService extends Context.Service<
  BeginClaimCheckService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly branch: string | undefined;
    }) => Effect.Effect<
      {
        readonly claimsId: string;
        readonly begun: boolean;
        readonly overview: WalkthroughOverview;
      },
      OverviewNotFoundError
    >;
  }
>()('@porcelain/walkthroughs/BeginClaimCheckService') {
  static readonly layer = Layer.effect(
    BeginClaimCheckService,
    Effect.gen(function* () {
      const store = yield* OverviewStore;
      return {
        execute: Effect.fn('BeginClaimCheckService.execute')(function* (input) {
          const overview = yield* store.read(input);
          if (overview.claims === undefined)
            return yield* new OverviewNotFoundError();
          const { id: claimsId, check } = overview.claims;
          if (check.status === 'checking')
            return { claimsId, begun: false, overview };
          yield* store.saveCheck({
            worktreeId: input.worktreeId,
            claimsId,
            check: { status: 'checking' },
          });
          return { claimsId, begun: true, overview: yield* store.read(input) };
        }),
      };
    }),
  );
}
