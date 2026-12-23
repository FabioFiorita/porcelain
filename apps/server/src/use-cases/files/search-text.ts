import {
  type SearchTextQuery,
  type SearchTextResponse,
} from '@porcelain/contracts/files';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import { TextSearcher } from '@porcelain/files/ports';
import { Effect, Context, Layer } from 'effect';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';

export class SearchTextUseCase extends Context.Service<
  SearchTextUseCase,
  {
    readonly execute: (
      input: WorktreeParams & SearchTextQuery,
    ) => Effect.Effect<SearchTextResponse, WorktreeAccessFailure>;
  }
>()('@porcelain/server/SearchTextUseCase') {
  static readonly layer = Layer.effect(
    SearchTextUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const searcher = yield* TextSearcher;
      return {
        execute: Effect.fn('SearchTextUseCase.execute')((input) =>
          access.read(input.worktreeId, (worktree) =>
            searcher
              .search({ worktreeId: worktree.id, text: input.text })
              .pipe(
                Effect.map((found) => ({ worktreeId: worktree.id, ...found })),
              ),
          ),
        ),
      };
    }),
  );
}
