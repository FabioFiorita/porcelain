import { requestBody } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import { requestBodyLimit } from '../../hooks/request-body.ts';
import { FilesApi } from '@porcelain/contracts/files';
import { Clock, Effect, Layer } from 'effect';
import { requestCredential } from '../../hooks/authenticate.ts';
import type { PreviewFileTickets } from '../../hooks/preview-file-ticket.ts';
import { RequestContext } from '../../request-context.ts';
import { RequestError } from '../../../runtime/errors/request-error.ts';
import { ReadPreviewFileUseCase } from '../../../use-cases/files/read-preview-file.ts';
import { previewFileResponse } from './preview-file-response.ts';
import { HttpApiBuilder } from 'effect/http-api';
import { EditFileUseCase } from '../../../use-cases/files/edit-file.ts';
import { ListDirectoryUseCase } from '../../../use-cases/files/list-directory.ts';
import { ListWorktreePathsUseCase } from '../../../use-cases/files/list-worktree-paths.ts';
import { ReadFileAssetUseCase } from '../../../use-cases/files/read-file-asset.ts';
import { ReadFileVersionUseCase } from '../../../use-cases/files/read-file-version.ts';
import { ReadPreviewAssetsUseCase } from '../../../use-cases/files/read-preview-assets.ts';
import { ReadTextFileUseCase } from '../../../use-cases/files/read-text-file.ts';
import { SearchTextUseCase } from '../../../use-cases/files/search-text.ts';

function filesHandlers(tickets: PreviewFileTickets) {
  return HttpApiBuilder.group(
    FilesApi,
    'files',
    Effect.fnUntraced(function* (handlers) {
      const listDirectory = yield* ListDirectoryUseCase;
      const listWorktreePaths = yield* ListWorktreePathsUseCase;
      const searchText = yield* SearchTextUseCase;
      const readTextFile = yield* ReadTextFileUseCase;
      const readFileVersion = yield* ReadFileVersionUseCase;
      const readFileAsset = yield* ReadFileAssetUseCase;
      const readPreviewFile = yield* ReadPreviewFileUseCase;
      const readPreviewAssets = yield* ReadPreviewAssetsUseCase;
      const editFile = yield* EditFileUseCase;
      return handlers
        .handle('listDirectory', ({ params, query }) =>
          listDirectory.execute({ ...params, ...query }),
        )
        .handle('listWorktreePaths', ({ params }) =>
          listWorktreePaths.execute(params),
        )
        .handle('searchText', ({ params, query }) =>
          searchText.execute({ ...params, ...query }),
        )
        .handle('readTextFile', ({ params, query }) =>
          readTextFile.execute({ ...params, ...query }),
        )
        .handle('readFileVersion', ({ params, query }) =>
          readFileVersion.execute({ ...params, ...query }),
        )
        .handle('readFileAsset', ({ params, query }) =>
          readFileAsset.execute({ ...params, ...query }),
        )
        .handle('readPreviewFile', ({ params, query, request }) =>
          Effect.gen(function* () {
            const file = yield* readPreviewFile.execute({
              ...params,
              ...query,
            });
            if (!file)
              return yield* Effect.die(
                new RequestError({
                  statusCode: 404,
                  message: 'File not found',
                }),
              );
            return previewFileResponse(file, request.headers);
          }),
        )
        .handle('readPreviewAssets', ({ params, payload }) =>
          Effect.gen(function* () {
            const context = yield* RequestContext;
            const credential = requestCredential(context);
            const now = yield* Clock.currentTimeMillis;
            const response = yield* readPreviewAssets.execute({
              ...params,
              ...payload,
            });
            return {
              assets: response.assets.map((asset) =>
                asset.kind !== 'stream'
                  ? asset
                  : credential
                    ? {
                        ...asset,
                        ticket: tickets.issue(
                          { ...params, path: asset.path },
                          credential,
                          now,
                        ),
                      }
                    : { kind: 'unavailable' as const, path: asset.path },
              ),
            };
          }),
        )
        .handle('editFile', ({ params, payload }) =>
          editFile.execute({ ...params, ...payload }),
        );
    }),
  );
}

export function filesRoutes(
  limits: { editFileBodyBytes: number },
  tickets: PreviewFileTickets,
) {
  return HttpApiBuilder.layer(FilesApi).pipe(
    Layer.provide(filesHandlers(tickets)),
    Layer.provide(handlerAudit.layer),
    Layer.provide(requestBody.layer),
    Layer.provide(
      requestBodyLimit(
        FilesApi.groups.files.endpoints.editFile,
        limits.editFileBodyBytes,
      ),
    ),
  );
}
