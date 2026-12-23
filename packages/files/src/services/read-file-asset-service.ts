import { fileFailure } from './file-failure.ts';
import { ReadFileAssetOptions } from '../ports/preview.ts';
import { type WorktreeRead } from '@porcelain/effects/worktree';
import { encodeBase64 } from '@porcelain/kernel/rules';
import { Effect, Context, Layer } from 'effect';
import { ContentChangedError } from '../errors/content-changed-error.ts';
import { FileTooLargeError } from '../errors/file-too-large-error.ts';
import type { PathNotFoundError } from '../errors/path-not-found-error.ts';
import type { PathNotReadableError } from '../errors/path-not-readable-error.ts';
import { UnsupportedAssetTypeError } from '../errors/unsupported-asset-type-error.ts';
import {
  type ReadFileAssetInput,
  type ReadFileAssetResult,
} from '../models/preview.ts';
import type { FileRead } from '../models/file.ts';
import { FileReader, StoredFileReader } from '../ports/file.ts';
import { assetMediaType } from '../rules/asset-media-type.ts';

type ReadFailureError =
  | PathNotFoundError
  | PathNotReadableError
  | ContentChangedError;

export type ReadFileAssetFailure =
  | ReadFailureError
  | FileTooLargeError
  | UnsupportedAssetTypeError;

export class ReadFileAssetService extends Context.Service<
  ReadFileAssetService,
  {
    readonly execute: (
      input: ReadFileAssetInput,
    ) => Effect.Effect<ReadFileAssetResult, ReadFileAssetFailure, WorktreeRead>;
  }
>()('@porcelain/files/ReadFileAssetService') {
  static readonly layer = Layer.effect(
    ReadFileAssetService,
    Effect.gen(function* () {
      const fileReaderCapability = yield* FileReader;
      const storedFileReaderCapability = yield* StoredFileReader;
      const optionsCapability = yield* ReadFileAssetOptions;
      const { maxBytes } = optionsCapability;
      const readVersion = Effect.fn('ReadFileAssetService.readVersion')(
        function* (
          worktreeId: string,
          path: string,
          objectId: string,
        ): Effect.fn.Return<FileRead, ContentChangedError, WorktreeRead> {
          const stored = yield* storedFileReaderCapability.read({
            worktreeId,
            objectId,
            maxBytes,
          });
          if (stored.kind !== 'failed') return stored;
          const current = yield* fileReaderCapability.read({
            worktreeId,
            path,
            maxBytes,
          });
          return current.kind === 'file' &&
            storedFileReaderCapability.isObject(
              current.bytes,
              current.bytes.length,
              objectId,
            )
            ? current
            : yield* new ContentChangedError();
        },
      );
      return {
        execute: Effect.fn('ReadFileAssetService.execute')(function* (
          input: ReadFileAssetInput,
        ): Effect.fn.Return<
          ReadFileAssetResult,
          ReadFileAssetFailure,
          WorktreeRead
        > {
          const mediaType = assetMediaType(input.path);
          if (mediaType === undefined)
            return yield* new UnsupportedAssetTypeError();
          const read = yield* input.objectId === undefined
            ? fileReaderCapability.read({
                worktreeId: input.worktreeId,
                path: input.path,
                maxBytes,
              })
            : readVersion(input.worktreeId, input.path, input.objectId);
          if (read.kind === 'failed')
            return yield* Effect.fail(fileFailure[read.failure]());
          if (read.kind === 'too-large') return yield* new FileTooLargeError();
          return {
            path: input.path,
            mediaType,
            base64: encodeBase64(
              read.bytes,
              optionsCapability.base64ChunkBytes,
            ),
          };
        }),
      };
    }),
  );
}
