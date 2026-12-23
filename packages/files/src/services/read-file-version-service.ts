import { type WorktreeRead } from '@porcelain/effects/worktree';
import { Context, Effect, Layer } from 'effect';
import { ContentChangedError } from '../errors/content-changed-error.ts';
import { FileTooLargeError } from '../errors/file-too-large-error.ts';
import { UnsupportedTextError } from '../errors/unsupported-text-error.ts';
import type { FileVersion, ReadFileVersionInput } from '../models/file.ts';
import {
  FileReader,
  ReadTextFileOptions,
  StoredFileReader,
} from '../ports/file.ts';

export type ReadFileVersionFailure =
  | ContentChangedError
  | FileTooLargeError
  | UnsupportedTextError;

export class ReadFileVersionService extends Context.Service<
  ReadFileVersionService,
  {
    readonly execute: (
      input: ReadFileVersionInput,
    ) => Effect.Effect<FileVersion, ReadFileVersionFailure, WorktreeRead>;
  }
>()('@porcelain/files/ReadFileVersionService') {
  static readonly layer = Layer.effect(
    ReadFileVersionService,
    Effect.gen(function* () {
      const fileReaderCapability = yield* FileReader;
      const storedFileReaderCapability = yield* StoredFileReader;
      const { maxBytes } = yield* ReadTextFileOptions;
      return {
        execute: Effect.fn('ReadFileVersionService.execute')(function* (
          input: ReadFileVersionInput,
        ): Effect.fn.Return<FileVersion, ReadFileVersionFailure, WorktreeRead> {
          const { worktreeId, path, objectId } = input;
          const stored = yield* storedFileReaderCapability.readText({
            worktreeId,
            objectId,
            maxBytes,
          });
          if (stored.kind === 'text')
            return { worktreeId, objectId, text: stored.text };
          if (stored.kind === 'too-large')
            return yield* new FileTooLargeError();
          if (stored.failure === 'unsupported-text')
            return yield* new UnsupportedTextError();
          const current = yield* fileReaderCapability.readText({
            worktreeId,
            path,
            maxBytes,
          });
          if (
            current.kind !== 'text' ||
            !storedFileReaderCapability.isObject(
              current.text,
              current.byteLength,
              objectId,
            )
          )
            return yield* new ContentChangedError();
          return { worktreeId, objectId, text: current.text };
        }),
      };
    }),
  );
}
