import { Context, DateTime, Effect, Layer } from 'effect';
import { IdSource } from '@porcelain/kernel/ports';
import type {
  ClaimDraft,
  ClaimedFile,
  ClaimSources,
} from '../models/overview.ts';
import { OverviewStore } from '../ports/overview-store.ts';
import { resolveClaims } from '../rules/resolve-claims.ts';

export class AddOverviewService extends Context.Service<
  AddOverviewService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly branch: string | undefined;
      readonly headOid: string;
      readonly html: string | undefined;
      readonly review:
        | {
            readonly mergeBaseOid: string;
            readonly claims: readonly ClaimDraft[];
            readonly files: readonly ClaimedFile[];
            readonly sources: ClaimSources;
          }
        | undefined;
    }) => Effect.Effect<{
      readonly claims: number;
      readonly unexplained: readonly string[];
      readonly warnings: readonly string[];
    }>;
  }
>()('@porcelain/walkthroughs/AddOverviewService') {
  static readonly layer = Layer.effect(
    AddOverviewService,
    Effect.gen(function* () {
      const store = yield* OverviewStore;
      const ids = yield* IdSource;
      return {
        execute: Effect.fn('AddOverviewService.execute')(function* (input) {
          const { html, review, headOid } = input;
          const addedAt = yield* DateTime.now.pipe(
            Effect.map(DateTime.formatIso),
          );
          if (html !== undefined)
            yield* store.savePage(
              input,
              { id: ids.next(), addedAt, headOid },
              html,
            );
          if (review === undefined)
            return { claims: 0, unexplained: [], warnings: [] };
          const { claims, unexplained, warnings } = resolveClaims(
            review.claims,
            review.files,
            review.sources,
          );
          yield* store.saveClaims(input, {
            id: ids.next(),
            addedAt,
            headOid,
            mergeBaseOid: review.mergeBaseOid,
            items: claims,
            check: { status: 'checking' },
          });
          return { claims: claims.length, unexplained, warnings };
        }),
      };
    }),
  );
}
