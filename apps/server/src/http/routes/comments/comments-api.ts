import { CommentsApi, OwnerCommentsApi } from '@porcelain/contracts/comments';
import { HttpApiBuilder } from 'effect/http-api';
import { Effect, Layer } from 'effect';
import { handlerAudit } from '../../diagnostics.ts';
import { requestBody } from '../../hooks/request-body.ts';
import { ListCommentsUseCase } from '../../../use-cases/comments/list-comments.ts';
import { ChangeCommentUseCase } from '../../../use-cases/comments/change-comment.ts';
import { PreviewCommentReviewUseCase } from '../../../use-cases/comments/preview-comment-review.ts';
import { PublishCommentReviewUseCase } from '../../../use-cases/comments/publish-comment-review.ts';
import { ReadOwnerCommentsUseCase } from '../../../use-cases/comments/read-owner-comments.ts';

const handlers = HttpApiBuilder.group(
  CommentsApi,
  'comments',
  Effect.fnUntraced(function* (handlers) {
    const listComments = yield* ListCommentsUseCase;
    const changeComment = yield* ChangeCommentUseCase;
    const previewReview = yield* PreviewCommentReviewUseCase;
    const publishReview = yield* PublishCommentReviewUseCase;
    return handlers
      .handle('listComments', ({ params }) => listComments.execute(params))
      .handle('addComment', ({ params, payload }) =>
        changeComment.execute({ ...params, ...payload, kind: 'add' }),
      )
      .handle('editComment', ({ params, payload }) =>
        changeComment.execute({
          ...params,
          ...payload,
          kind: 'edit',
        }),
      )
      .handle('deleteComment', ({ params }) =>
        changeComment.execute({
          ...params,
          kind: 'delete',
        }),
      )
      .handle('previewCommentReview', ({ params }) =>
        previewReview.execute(params),
      )
      .handle('publishCommentReview', ({ params, payload }) =>
        publishReview.execute({ ...params, ...payload }),
      );
  }),
);

export const commentsRoutes = HttpApiBuilder.layer(CommentsApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);

const ownerHandlers = HttpApiBuilder.group(
  OwnerCommentsApi,
  'ownerComments',
  Effect.fnUntraced(function* (handlers) {
    const readOwnerComments = yield* ReadOwnerCommentsUseCase;
    return handlers.handle('readOwnerComments', ({ query }) =>
      readOwnerComments.execute(query),
    );
  }),
);

export const ownerCommentsRoutes = HttpApiBuilder.layer(OwnerCommentsApi).pipe(
  Layer.provide(ownerHandlers),
  Layer.provide(handlerAudit.layer),
);
