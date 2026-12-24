import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import {
  GitActionsApi,
  runGitActionResponseSchema,
} from '@porcelain/contracts/git-actions';
import { Effect, Layer, Schema } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { GenerateCommitDraftUseCase } from '../../../use-cases/git-actions/generate-commit-draft.ts';
import { ListCommitModelsUseCase } from '../../../use-cases/git-actions/list-commit-models.ts';
import { ReadGitActionReceiptUseCase } from '../../../use-cases/git-actions/read-git-action-receipt.ts';
import { RunGitActionUseCase } from '../../../use-cases/git-actions/run-git-action.ts';
import { gitActionReceiptStatus } from '../../status-policy.ts';

const handlers = HttpApiBuilder.group(
  GitActionsApi,
  'gitActions',
  Effect.fnUntraced(function* (handlers) {
    const generateCommitDraft = yield* GenerateCommitDraftUseCase;
    const listCommitModels = yield* ListCommitModelsUseCase;
    const readGitActionReceipt = yield* ReadGitActionReceiptUseCase;
    const runGitAction = yield* RunGitActionUseCase;
    return handlers
      .handle('generateCommitDraft', ({ params, payload }) =>
        generateCommitDraft.execute({ ...params, ...payload }),
      )
      .handle('listCommitModels', ({ query }) =>
        listCommitModels.execute(query),
      )
      .handle('readGitActionReceipt', ({ params }) =>
        readGitActionReceipt.execute(params),
      )
      .handle('runGitAction', ({ params, payload }) =>
        Effect.flatMap(
          runGitAction.execute({ ...params, ...payload }),
          (receipt) =>
            Schema.encodeEffect(runGitActionResponseSchema)(receipt).pipe(
              Effect.flatMap((body) =>
                HttpServerResponse.json(body, {
                  status: gitActionReceiptStatus(receipt),
                }),
              ),
              Effect.orDie,
            ),
        ),
      );
  }),
);

export const gitActionsRoutes = HttpApiBuilder.layer(GitActionsApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);
