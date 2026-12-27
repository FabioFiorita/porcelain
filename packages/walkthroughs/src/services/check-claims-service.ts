import { Context, DateTime, Effect, Layer } from 'effect';
import type { ClaimCheck } from '../models/overview.ts';
import { ClaimChecker } from '../ports/claim-checker.ts';
import { OverviewStore } from '../ports/overview-store.ts';
import { ResolveWalkthroughWriterService } from './resolve-walkthrough-writer-service.ts';

export class CheckClaimsService extends Context.Service<
  CheckClaimsService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly worktreePath: string;
      readonly projectId: string;
      readonly branch: string | undefined;
      readonly claimsId: string;
    }) => Effect.Effect<void>;
  }
>()('@porcelain/walkthroughs/CheckClaimsService') {
  static readonly layer = Layer.effect(
    CheckClaimsService,
    Effect.gen(function* () {
      const store = yield* OverviewStore;
      const checker = yield* ClaimChecker;
      const writers = yield* ResolveWalkthroughWriterService;
      return {
        execute: Effect.fn('CheckClaimsService.execute')(function* (input) {
          const { claims } = yield* store.read(input);
          if (claims?.id !== input.claimsId) return;
          const settle = (check: ClaimCheck) =>
            store.saveCheck({ ...input, check }).pipe(Effect.asVoid);
          yield* Effect.gen(function* () {
            const writer = yield* writers.execute({
              projectId: input.projectId,
              writer: undefined,
            });
            const verdicts = yield* checker.check({
              writer,
              worktreePath: input.worktreePath,
              mergeBaseOid: claims.mergeBaseOid,
              headOid: claims.headOid,
              claims: claims.items,
            });
            yield* settle({
              status: 'checked',
              checkedAt: yield* DateTime.now.pipe(
                Effect.map(DateTime.formatIso),
              ),
              verdicts,
            });
          }).pipe(
            Effect.catch(({ kind, message }) =>
              settle({ status: 'failed', failure: { kind, message } }),
            ),
            Effect.onInterrupt(() =>
              settle({
                status: 'failed',
                failure: {
                  kind: 'other',
                  message: 'The check was interrupted.',
                },
              }),
            ),
          );
        }),
      };
    }),
  );
}
