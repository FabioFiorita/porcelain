import { Context, Effect, Layer } from 'effect';
import { OverviewNotFoundError } from '../errors/overview-not-found-error.ts';
import { OverviewStore } from '../ports/overview-store.ts';

export class ReadOverviewPageService extends Context.Service<
  ReadOverviewPageService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly pageId: string;
    }) => Effect.Effect<{ readonly html: string }, OverviewNotFoundError>;
  }
>()('@porcelain/walkthroughs/ReadOverviewPageService') {
  static readonly layer = Layer.effect(
    ReadOverviewPageService,
    Effect.gen(function* () {
      const store = yield* OverviewStore;
      return {
        execute: Effect.fn('ReadOverviewPageService.execute')(
          function* (input) {
            const html = yield* store.readHtml(input);
            if (html === undefined) return yield* new OverviewNotFoundError();
            return { html };
          },
        ),
      };
    }),
  );
}
