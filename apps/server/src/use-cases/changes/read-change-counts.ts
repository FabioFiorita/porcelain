import { type MissingEnvironmentIdentityError } from '@porcelain/access/errors';
import { ReadEnvironmentService } from '@porcelain/access/services';
import { ReadWorktreeStatusService } from '@porcelain/changes/services';
import {
  type ReadChangeCountsQuery,
  type ReadChangeCountsResponse,
} from '@porcelain/contracts/changes';
import { logicalPath } from '@porcelain/kernel/rules';
import { Context, Effect, Layer, Option } from 'effect';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

const WORKTREES_AT_ONCE = 2;

export class ReadChangeCountsUseCase extends Context.Service<
  ReadChangeCountsUseCase,
  {
    readonly execute: (
      input: ReadChangeCountsQuery,
    ) => Effect.Effect<
      ReadChangeCountsResponse,
      MissingEnvironmentIdentityError
    >;
  }
>()('@porcelain/server/ReadChangeCountsUseCase') {
  static readonly layer = Layer.effect(
    ReadChangeCountsUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const readWorktreeStatusCapability = yield* ReadWorktreeStatusService;
      const readEnvironmentCapability = yield* ReadEnvironmentService;

      const count = (worktreeId: string) =>
        accessCapability
          .read(worktreeId, () =>
            readWorktreeStatusCapability.execute({ worktreeId }),
          )
          .pipe(
            Effect.map((status) => ({
              worktreeId,
              changedFiles:
                new Set(status.changes.map(logicalPath)).size +
                status.omittedChanges,
            })),
            Effect.option,
          );

      return {
        execute: Effect.fn('ReadChangeCountsUseCase.execute')(function* (
          input: ReadChangeCountsQuery,
        ): Effect.fn.Return<
          ReadChangeCountsResponse,
          MissingEnvironmentIdentityError
        > {
          const { environmentId } = yield* readEnvironmentCapability.execute();
          const counts = yield* Effect.forEach(
            new Set(input.worktreeIds),
            count,
            { concurrency: WORKTREES_AT_ONCE },
          );
          return {
            environmentId,
            counts: counts.flatMap(Option.toArray),
          };
        }),
      };
    }),
  );
}
