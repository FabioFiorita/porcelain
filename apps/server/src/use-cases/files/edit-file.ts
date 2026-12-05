import {
  type EditFileRequest,
  type EditFileResponse,
} from '@porcelain/contracts/files';
import { type WorktreeParams } from '@porcelain/contracts/shared';
import {
  type EditFileFailure,
  EditFileService,
} from '@porcelain/files/services';
import { Cause, Effect, Context, Layer } from 'effect';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { Logger } from '../../ports/logger.ts';
import { InvalidateReviewedMarksUseCasePort } from '../../ports/invalidate-reviewed-marks-use-case-port.ts';
import { MoveFilePreferencesUseCasePort } from '../../ports/move-file-preferences-use-case-port.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { type WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';

export class EditFileUseCase extends Context.Service<
  EditFileUseCase,
  {
    readonly execute: (
      input: WorktreeParams & EditFileRequest,
    ) => Effect.Effect<
      EditFileResponse,
      EditFileFailure | WorktreeAccessFailure
    >;
  }
>()('@porcelain/server/EditFileUseCase') {
  static readonly layer = Layer.effect(
    EditFileUseCase,
    Effect.gen(function* () {
      const accessCapability = yield* WorktreeAccess;
      const editFileCapability = yield* EditFileService;
      const invalidateReviewedMarksCapability =
        yield* InvalidateReviewedMarksUseCasePort;
      const moveFilePreferencesCapability =
        yield* MoveFilePreferencesUseCasePort;
      const eventsCapability = yield* EventPublisher;
      const loggerCapability = yield* Logger;
      const operationMovePreferences = Effect.fn(
        'EditFileUseCase.movePreferences',
      )(function* (
        projectId: string,
        input: EditFileRequest,
      ): Effect.fn.Return<void> {
        if (input.kind !== 'move' && input.kind !== 'trash') return;
        const moved = moveFilePreferencesCapability.execute({
          projectId,
          path: input.path,
          destination: input.kind === 'move' ? input.destination : undefined,
        });
        yield* Effect.catchCause(moved, (cause) =>
          Effect.sync(() =>
            loggerCapability.failure({
              kind: 'file-preferences',
              projectId,
              error: Cause.squash(cause),
            }),
          ),
        );
      });
      const operationAnnounce = Effect.fn('EditFileUseCase.announce')(
        function* (
          worktreeId: string,
          paths: string[],
        ): Effect.fn.Return<void> {
          const invalidated = invalidateReviewedMarksCapability.execute({
            worktreeId,
            paths,
          });
          yield* Effect.catchCause(invalidated, (cause) =>
            Effect.sync(() =>
              loggerCapability.failure({
                kind: 'reviewed-marks',
                worktreeId,
                error: Cause.squash(cause),
              }),
            ),
          );
          yield* eventsCapability.filesChanged({ worktreeId, paths });
        },
      );
      return {
        execute: Effect.fn('EditFileUseCase.execute')(function* (
          input: WorktreeParams & EditFileRequest,
        ): Effect.fn.Return<
          EditFileResponse,
          EditFileFailure | WorktreeAccessFailure
        > {
          const { worktreeId } = input;
          const paths =
            input.kind === 'move'
              ? [input.path, input.destination]
              : input.kind === 'copy'
                ? [input.destination]
                : [input.path];
          let projectId: string | undefined;
          return yield* accessCapability.write(
            worktreeId,
            (worktree) => {
              projectId = worktree.projectId;
              return editFileCapability.execute({
                worktreeId: worktree.id,
                command: input,
              });
            },
            () =>
              Effect.gen(function* () {
                yield* operationAnnounce(worktreeId, paths);
                if (projectId !== undefined)
                  yield* operationMovePreferences(projectId, input);
              }),
          );
        }),
      };
    }),
  );
}
