import { type WorktreeRead } from '@porcelain/effects/worktree';
import { Effect, Context, Layer } from 'effect';
import {
  type TextSearchInput,
  type TextSearchRead,
} from '../models/text-search.ts';
import { TextSearcher } from '../ports/text-searcher.ts';

export class SearchTextService extends Context.Service<
  SearchTextService,
  {
    readonly execute: (
      input: TextSearchInput,
    ) => Effect.Effect<
      TextSearchRead & { worktreeId: string },
      never,
      WorktreeRead
    >;
  }
>()('@porcelain/files/SearchTextService') {
  static readonly layer = Layer.effect(
    SearchTextService,
    Effect.gen(function* () {
      const searcher = yield* TextSearcher;
      return {
        execute: Effect.fn('SearchTextService.execute')((input) =>
          searcher
            .search(input)
            .pipe(
              Effect.map((found) => ({
                worktreeId: input.worktreeId,
                ...found,
              })),
            ),
        ),
      };
    }),
  );
}
