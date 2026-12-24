import {
  type ReadFileVersionQuery,
  type ReadFileVersionResponse,
} from '@porcelain/contracts/files';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import {
  ReadFileVersionService,
  type ReadFileVersionFailure,
} from '@porcelain/files/services';
import { Effect, Context, Layer } from 'effect';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';

export class ReadFileVersionUseCase extends Context.Service<
  ReadFileVersionUseCase,
  {
    readonly execute: (
      input: WorktreeParams & ReadFileVersionQuery,
    ) => Effect.Effect<
      ReadFileVersionResponse,
      WorktreeAccessFailure | ReadFileVersionFailure
    >;
  }
>()('@porcelain/server/ReadFileVersionUseCase') {
  static readonly layer = Layer.effect(
    ReadFileVersionUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const readFileVersionCapability = yield* ReadFileVersionService;

      return {
        execute: Effect.fn('ReadFileVersionUseCase.execute')(function* (
          input: WorktreeParams & ReadFileVersionQuery,
        ): Effect.fn.Return<
          ReadFileVersionResponse,
          WorktreeAccessFailure | ReadFileVersionFailure
        > {
          return yield* accessCapability.read(input.worktreeId, (worktree) =>
            readFileVersionCapability.execute({
              ...input,
              worktreeId: worktree.id,
            }),
          );
        }),
      };
    }),
  );
}
