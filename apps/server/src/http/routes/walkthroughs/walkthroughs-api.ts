import type { ReadWalkthroughWriterSettingsUseCase } from '../../../use-cases/walkthroughs/read-walkthrough-writer-settings.ts';
import type { ChangeWriterProfileUseCase } from '../../../use-cases/walkthroughs/change-writer-profile.ts';
import type { SaveDefaultWalkthroughWriterUseCase } from '../../../use-cases/walkthroughs/save-default-walkthrough-writer.ts';
import {
  presentWalkthrough,
  presentWalkthroughConversations,
} from '../../presenters/walkthrough.ts';
import { Layer, Effect, type Context } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { HttpServerResponse } from 'effect/http';
import {
  CAPTURED_EXCERPT_ACCEPT,
  COMPACT_WALKTHROUGH_ACCEPT,
  WalkthroughsApi,
} from '@porcelain/contracts/walkthroughs';
import { RequestCaller } from '@porcelain/contracts/shared';
import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import type { StartWalkthroughUseCase } from '../../../use-cases/walkthroughs/start-walkthrough.ts';
import type { ReadWalkthroughUseCase } from '../../../use-cases/walkthroughs/read-walkthrough.ts';
import type { ReadWalkthroughAssetUseCase } from '../../../use-cases/walkthroughs/read-walkthrough-asset.ts';
import type { ListWalkthroughConversationsUseCase } from '../../../use-cases/walkthroughs/list-walkthrough-conversations.ts';
import type { AddWalkthroughMessageUseCase } from '../../../use-cases/walkthroughs/add-walkthrough-message.ts';
import type { RetryWalkthroughAnswerUseCase } from '../../../use-cases/walkthroughs/retry-walkthrough-answer.ts';
import type { DecideWalkthroughCallUseCase } from '../../../use-cases/walkthroughs/decide-walkthrough-call.ts';
export function walkthroughsRoutes(useCases: {
  writerSettings: Context.Service.Shape<
    typeof ReadWalkthroughWriterSettingsUseCase
  >;
  changeProfile: Context.Service.Shape<typeof ChangeWriterProfileUseCase>;
  saveDefaultWriter: Context.Service.Shape<
    typeof SaveDefaultWalkthroughWriterUseCase
  >;
  start: Context.Service.Shape<typeof StartWalkthroughUseCase>;
  read: Context.Service.Shape<typeof ReadWalkthroughUseCase>;
  asset: Context.Service.Shape<typeof ReadWalkthroughAssetUseCase>;
  conversations: Context.Service.Shape<
    typeof ListWalkthroughConversationsUseCase
  >;
  addMessage: Context.Service.Shape<typeof AddWalkthroughMessageUseCase>;
  retryAnswer: Context.Service.Shape<typeof RetryWalkthroughAnswerUseCase>;
  decideCall: Context.Service.Shape<typeof DecideWalkthroughCallUseCase>;
}) {
  const handlers = HttpApiBuilder.group(
    WalkthroughsApi,
    'walkthroughs',
    (handlers) =>
      handlers
        .handle('readWalkthroughWriterSettings', ({ query }) =>
          useCases.writerSettings.execute(query),
        )
        .handle('changeWriterProfile', ({ payload }) =>
          useCases.changeProfile.execute(payload),
        )
        .handle('saveDefaultWalkthroughWriter', ({ payload }) =>
          useCases.saveDefaultWriter.execute(payload),
        )
        .handle('startWalkthrough', ({ params, payload }) =>
          useCases.start
            .execute({ ...params, ...payload })
            .pipe(Effect.map(presentWalkthrough)),
        )
        .handle('readWalkthrough', ({ params, query, headers }) =>
          useCases.read
            .execute(
              { ...params, ...query },
              headers.accept === CAPTURED_EXCERPT_ACCEPT,
            )
            .pipe(
              Effect.map((value) => ({
                ...value,
                attempt:
                  value.attempt === undefined
                    ? undefined
                    : presentWalkthrough(value.attempt),
                walkthrough:
                  value.walkthrough === undefined
                    ? undefined
                    : presentWalkthrough(
                        value.walkthrough,
                        headers.accept === COMPACT_WALKTHROUGH_ACCEPT,
                      ),
              })),
            ),
        )
        .handle(
          'readWalkthroughAsset',
          ({ params }) =>
            useCases.asset.execute(params).pipe(
              Effect.map((asset) =>
                HttpServerResponse.uint8Array(asset.bytes, {
                  contentType: asset.mediaType,
                }),
              ),
            ),
          { uninterruptible: false },
        )
        .handle('listWalkthroughConversations', ({ params }) =>
          useCases.conversations
            .execute(params)
            .pipe(Effect.map(presentWalkthroughConversations)),
        )
        .handle('addWalkthroughMessage', ({ params, payload }) =>
          useCases.addMessage
            .execute({ ...params, ...payload })
            .pipe(Effect.map(presentWalkthroughConversations)),
        )
        .handle('retryWalkthroughAnswer', ({ params }) =>
          useCases.retryAnswer
            .execute(params)
            .pipe(Effect.map(presentWalkthroughConversations)),
        )
        .handle('decideWalkthroughCall', ({ params, payload }) =>
          Effect.gen(function* () {
            const caller = yield* RequestCaller;
            const view = yield* useCases.decideCall.execute({
              ...params,
              ...payload,
              caller,
            });
            return presentWalkthroughConversations(view);
          }),
        ),
  );
  return HttpApiBuilder.layer(WalkthroughsApi).pipe(
    Layer.provide(handlers),
    Layer.provide(handlerAudit.layer),
    Layer.provide(requestBody.layer),
  );
}
