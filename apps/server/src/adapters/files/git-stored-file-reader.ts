import type { StoredFileInput, TextRead } from '@porcelain/files/models';
import { StoredFileReader } from '@porcelain/files/ports';
import { isGitObject, readBlob } from '@porcelain/git/inspection';
import { Effect, Layer } from 'effect';
import { readGitEffect } from '../../runtime/git-io.ts';
import { captureGitPlatform } from '@porcelain/git/discovery';
import type { OpenInspection } from '../changes/inspection-checkouts.ts';
import { decodedText } from './filesystem-file-reader.ts';

export const gitStoredFileReaderLayer = (open: OpenInspection) =>
  Layer.effect(
    StoredFileReader,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      const read = Effect.fn('GitStoredFileReader.read')(
        ({ worktreeId, objectId, maxBytes }: StoredFileInput) =>
          readGitEffect(
            worktreeId,
            Effect.gen(function* () {
              const { checkout, limits } = yield* open(worktreeId);
              yield* checkout.verify();
              const blob = yield* readBlob(
                checkout,
                { oid: objectId, maxBytes },
                limits,
              );
              switch (blob.kind) {
                case 'too-large':
                  return blob;
                case 'missing':
                  return { kind: 'failed', failure: 'missing' } as const;
                case 'bytes':
                  return {
                    kind: 'file',
                    bytes: blob.bytes,
                    revision: objectId,
                  } as const;
              }
            }).pipe(provideGit),
          ).pipe(Effect.orDie),
      );
      return {
        isObject: isGitObject,
        read,
        readText: Effect.fn('GitStoredFileReader.readText')(function* (
          input: StoredFileInput,
        ) {
          const stored = yield* read(input);
          if (stored.kind !== 'file') return stored;
          const text = decodedText(stored.bytes);
          return text === undefined
            ? ({
                kind: 'failed',
                failure: 'unsupported-text',
              } satisfies TextRead)
            : ({
                kind: 'text',
                text,
                byteLength: stored.bytes.length,
                revision: stored.revision,
              } satisfies TextRead);
        }),
      };
    }),
  );
