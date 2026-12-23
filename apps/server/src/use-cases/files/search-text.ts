import {
  type SearchTextQuery,
  type SearchTextResponse,
} from '@porcelain/contracts/files';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import { SearchTextService } from '@porcelain/files/services';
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
      const search = yield* SearchTextService;
      return {
        execute: Effect.fn('SearchTextUseCase.execute')((input) =>
          access.read(input.worktreeId, (worktree) =>
            search.execute({ ...input, worktreeId: worktree.id }),
          ),
        ),
      };
    }),
  );
}
