import { ChangeStatusReader } from '@porcelain/changes/ports';
import { Context, Effect, Layer } from 'effect';
import type { GitIoFailure } from '@porcelain/git/errors';
import { ReadTextFileService } from '@porcelain/files/services';
import type {
  DraftCommentNotFoundError,
  DraftCommentPublishedError,
} from '@porcelain/reviews/errors';
import {
  EditDraftCommentService,
  ListCommentedPathsService,
  ListDraftCommentsService,
  SaveDraftCommentService,
} from '@porcelain/reviews/services';
import { followedPath } from '@porcelain/reviews/rules';
import type {
  ChangeCommentInput,
  CommentsResponse,
} from '@porcelain/contracts/comments';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import {
  readCommentedText,
  readCommentsView,
} from '../../runtime/read-comments-view.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
import type { WorktreeAccessFailure } from '../../ports/worktree-access-failure.ts';

export class ChangeCommentUseCase extends Context.Service<
  ChangeCommentUseCase,
  {
    readonly execute: (
      input: ChangeCommentInput,
    ) => Effect.Effect<
      CommentsResponse,
      | WorktreeAccessFailure
      | GitIoFailure
      | DraftCommentNotFoundError
      | DraftCommentPublishedError
    >;
  }
>()('@porcelain/server/ChangeCommentUseCase') {
  static readonly layer = Layer.effect(
    ChangeCommentUseCase,
    Effect.gen(function* () {
      const access = yield* WorktreeAccess;
      const save = yield* SaveDraftCommentService;
      const edit = yield* EditDraftCommentService;
      const events = yield* EventPublisher;
      const capabilities = {
        status: yield* ChangeStatusReader,
        texts: yield* ReadTextFileService,
        paths: yield* ListCommentedPathsService,
        list: yield* ListDraftCommentsService,
      };
      return {
        execute: Effect.fn('ChangeCommentUseCase.execute')(function* (input) {
          const { worktreeId } = input;
          const view = yield* access.reviews(worktreeId, 'write', () =>
            Effect.gen(function* () {
              if (input.kind === 'add') {
                const status = yield* capabilities.status.readStatus({
                  worktreeId,
                });
                const path = followedPath(input.anchor);
                yield* save.execute({
                  worktreeId,
                  branch: status.branch?.name ?? '',
                  headOid: status.headOid ?? '',
                  anchor: input.anchor,
                  text: input.text,
                  fileText:
                    path === undefined
                      ? undefined
                      : yield* readCommentedText(
                          capabilities.texts,
                          worktreeId,
                          path,
                        ),
                });
              } else
                yield* edit.execute({
                  worktreeId,
                  id: input.commentId,
                  text: input.kind === 'edit' ? input.text : undefined,
                });
              return yield* readCommentsView(capabilities, worktreeId);
            }),
          );
          yield* events.worktreeChanged({ worktreeId, change: 'comments' });
          return view;
        }),
      };
    }),
  );
}
