import { ReviewedFilesApi } from '@porcelain/contracts/changes';
import { HttpApiBuilder } from 'effect/http-api';
import { Effect, Layer } from 'effect';
import { handlerAudit } from '../../diagnostics.ts';
import { requestBody } from '../../hooks/request-body.ts';
import { ListReviewedFilesUseCase } from '../../../use-cases/reviews/list-reviewed-files.ts';
import { SetReviewedFilesUseCase } from '../../../use-cases/reviews/set-reviewed-files.ts';
import { RemoveReviewedFilesUseCase } from '../../../use-cases/reviews/remove-reviewed-files.ts';
const handlers = HttpApiBuilder.group(
  ReviewedFilesApi,
  'reviewedFiles',
  Effect.fnUntraced(function* (handlers) {
    const listReviewedFiles = yield* ListReviewedFilesUseCase;
    const setReviewedFiles = yield* SetReviewedFilesUseCase;
    const removeReviewedFiles = yield* RemoveReviewedFilesUseCase;
    return handlers
      .handle('listReviewedFiles', ({ params, query }) =>
        listReviewedFiles.execute({ ...params, ...query }),
      )
      .handle('setReviewedFile', ({ params, payload }) =>
        setReviewedFiles.execute({
          ...params,
          ...payload,
          onConflict: 'refuse',
        }),
      )
      .handle('setReviewedFiles', ({ params, payload }) =>
        setReviewedFiles.execute({
          ...params,
          ...payload,
          onConflict: 'report',
        }),
      )
      .handle('removeReviewedFile', ({ params, query }) =>
        removeReviewedFiles.execute({ ...params, ...query }),
      )
      .handle('removeReviewedFiles', ({ params, payload }) =>
        removeReviewedFiles.execute({ ...params, ...payload }),
      );
  }),
);

export const reviewedFilesRoutes = HttpApiBuilder.layer(ReviewedFilesApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);
