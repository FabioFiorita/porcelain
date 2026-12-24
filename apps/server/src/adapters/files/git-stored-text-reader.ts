import type { StoredTextInput, TextRead } from '@porcelain/files/models';
import { StoredTextReader } from '@porcelain/files/ports';
import { isGitObject, readBlob } from '@porcelain/git/inspection';
import { Effect, Layer } from 'effect';
import { readGitEffect } from '../../runtime/git-io.ts';
import { captureGitPlatform } from '@porcelain/git/discovery';
import type { OpenInspection } from '../changes/inspection-checkouts.ts';
import { decodedText } from './filesystem-file-reader.ts';

export const gitStoredTextReaderLayer = (open: OpenInspection) =>
  Layer.effect(
    StoredTextReader,
    Effect.gen(function* () {
      const provideGit = yield* captureGitPlatform();
      return {
        isObject: isGitObject,
        readText: Effect.fn('GitStoredTextReader.readText')(
          ({ worktreeId, objectId, maxBytes }: StoredTextInput) =>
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
                if (blob.kind === 'too-large') return blob;
                if (blob.kind === 'missing')
                  return {
                    kind: 'failed',
                    failure: 'missing',
                  } satisfies TextRead;
                const text = decodedText(blob.bytes);
                return text === undefined
                  ? ({
                      kind: 'failed',
                      failure: 'unsupported-text',
                    } satisfies TextRead)
                  : ({
                      kind: 'text',
                      text,
                      byteLength: blob.bytes.length,
                      revision: objectId,
                    } satisfies TextRead);
              }).pipe(provideGit),
            ).pipe(Effect.orDie),
        ),
      };
    }),
  );
