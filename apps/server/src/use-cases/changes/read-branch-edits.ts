import { Effect, Context, Layer } from 'effect';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import { type GitIoFailure } from '@porcelain/git/errors';
import {
  type BranchBaseNotFoundError,
  type CommitNotFoundError,
  type UnbornBranchError,
  type UnrelatedBranchError,
} from '@porcelain/changes/errors';
import { ReadBranchEditsService } from '@porcelain/changes/services';
import {
  type ReadBranchChangesQuery,
  type ReadBranchEditsResponse,
} from '@porcelain/contracts/changes';
import { type WorktreeParams } from '@porcelain/contracts/shared';

export class ReadBranchEditsUseCase extends Context.Service<
  ReadBranchEditsUseCase,
  {
    readonly execute: (
      input: WorktreeParams & ReadBranchChangesQuery,
    ) => Effect.Effect<
      ReadBranchEditsResponse,
      | WorktreeAccessFailure
      | GitIoFailure
      | BranchBaseNotFoundError
      | CommitNotFoundError
      | UnbornBranchError
      | UnrelatedBranchError
    >;
  }
>()('@porcelain/server/ReadBranchEditsUseCase') {
  static readonly layer = Layer.effect(
    ReadBranchEditsUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const readBranchEditsCapability = yield* ReadBranchEditsService;

      return {
        execute: Effect.fn('ReadBranchEditsUseCase.execute')(function* ({
          worktreeId,
          base,
        }: WorktreeParams & ReadBranchChangesQuery) {
          const edits = yield* accessCapability.read(worktreeId, () =>
            readBranchEditsCapability.execute({ worktreeId, base }),
          );
          return { worktreeId, ...edits };
        }),
      };
    }),
  );
}
