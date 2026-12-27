import { Context, Effect, Layer } from 'effect';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { WorktreeNotFoundError } from '@porcelain/kernel/errors';
import type {
  CommentsResponse,
  OwnerCommentsQuery,
} from '@porcelain/contracts/comments';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { ListCommentsUseCasePort } from '../../ports/list-comments-use-case-port.ts';
import { makeWorktreeAtPath } from '../../runtime/worktree-at-path.ts';

export class ReadOwnerCommentsUseCase extends Context.Service<
  ReadOwnerCommentsUseCase,
  {
    readonly execute: (
      input: OwnerCommentsQuery,
    ) => Effect.Effect<
      CommentsResponse,
      WorktreeAccessFailure | GitIoFailure | WorktreeNotFoundError
    >;
  }
>()('@porcelain/server/ReadOwnerCommentsUseCase') {
  static readonly layer = Layer.effect(
    ReadOwnerCommentsUseCase,
    Effect.gen(function* () {
      const comments = yield* ListCommentsUseCasePort;
      const worktreeAtPath = yield* makeWorktreeAtPath;
      return {
        execute: Effect.fn('ReadOwnerCommentsUseCase.execute')(
          function* (input) {
            const worktreeId = yield* worktreeAtPath(input.path);
            return yield* comments.execute({ worktreeId });
          },
        ),
      };
    }),
  );
}
