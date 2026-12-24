import { ChangeStatusReader } from '@porcelain/changes/ports';
import { readWorktreeFingerprints } from '../../runtime/read-worktree-fingerprints.ts';
import { type GitIoFailure } from '@porcelain/git/errors';
import {
  type BranchBaseNotFoundError,
  type UnbornBranchError,
  type UnrelatedBranchError,
} from '@porcelain/changes/errors';
import { Effect, Context, Layer } from 'effect';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';
import {
  ReadBranchChangesService,
  ReadChangeFingerprintsService,
} from '@porcelain/changes/services';
import {
  type SetReviewedFilesRequest,
  type SetReviewedFilesResponse,
} from '@porcelain/contracts/changes';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import {
  CheckReviewedFilesService,
  SetReviewedFilesService,
} from '@porcelain/reviews/services';
import { EventPublisher } from '../../ports/event-publisher.ts';

const FILES_READ_ALONE = 100;

export class SetReviewedFilesUseCase extends Context.Service<
  SetReviewedFilesUseCase,
  {
    readonly execute: (
      input: WorktreeParams & SetReviewedFilesRequest,
    ) => Effect.Effect<
      SetReviewedFilesResponse,
      | WorktreeAccessFailure
      | GitIoFailure
      | BranchBaseNotFoundError
      | UnbornBranchError
      | UnrelatedBranchError
    >;
  }
>()('@porcelain/server/SetReviewedFilesUseCase') {
  static readonly layer = Layer.effect(
    SetReviewedFilesUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const statusReader = yield* ChangeStatusReader;
      const readChangeFingerprintsCapability =
        yield* ReadChangeFingerprintsService;
      const readBranchChangesCapability = yield* ReadBranchChangesService;
      const checkReviewedFilesCapability = yield* CheckReviewedFilesService;
      const setReviewedFilesCapability = yield* SetReviewedFilesService;
      const eventsCapability = yield* EventPublisher;
      return {
        execute: Effect.fn('SetReviewedFilesUseCase.execute')(function* (
          input: WorktreeParams & SetReviewedFilesRequest,
        ) {
          return yield* Effect.suspend(() => {
            const { worktreeId, scope, files } = input;
            const readChanges = Effect.fn(
              'SetReviewedFilesUseCase.readChanges',
            )(function* (paths?: readonly string[]) {
              if (input.scope !== 'branch') {
                const { changes } = yield* readWorktreeFingerprints(
                  statusReader,
                  readChangeFingerprintsCapability,
                  worktreeId,
                  'review',
                  paths,
                );
                return { branch: undefined, changes };
              }
              const range = yield* readBranchChangesCapability.execute({
                worktreeId,
                base: input.base,
                paths,
              });
              return { branch: range.head.branch, changes: range.files };
            });
            return accessCapability
              .changeReviewedMarks(
                worktreeId,
                () =>
                  Effect.gen(function* () {
                    if (files.length <= FILES_READ_ALONE) {
                      const read = yield* readChanges(
                        files.map((file) => file.path),
                      );
                      const settled =
                        yield* checkReviewedFilesCapability.execute({
                          worktreeId,
                          scope,
                          files,
                          ...read,
                        });
                      if (settled) return read;
                    }
                    return yield* readChanges();
                  }),
                ({ branch, changes }) =>
                  setReviewedFilesCapability.execute({
                    worktreeId,
                    scope,
                    branch,
                    files,
                    changes,
                  }),
                ({ changed }) =>
                  Effect.gen(function* () {
                    if (changed)
                      yield* eventsCapability.worktreeChanged({
                        worktreeId,
                        change: 'reviewed',
                      });
                  }),
              )
              .pipe(Effect.map(({ changed, ...result }) => result));
          });
        }),
      };
    }),
  );
}
