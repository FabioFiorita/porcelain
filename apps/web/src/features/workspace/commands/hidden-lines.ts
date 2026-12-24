import type { FileDiffMetadata } from '@pierre/diffs';
import { useAtomValue } from '@effect/atom-react';
import { fileVersionFailure, readFileVersion } from '@porcelain/client/files';
import type { FilesScope } from '@porcelain/client/files/rules';
import { Effect } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { notify } from '@/shared/views/notify';
import type { Connection } from '@/shared/workspace/connection';
import { isReopening } from '../adapters/code-entries';

const openHiddenLines = Atom.family(
  ({ connection, scope }: { connection: Connection; scope: FilesScope }) =>
    Atom.make((get) => {
      const read = (name: string, objectId = '') =>
        Effect.map(
          AtomRegistry.getResult(
            get.registry,
            readFileVersion({ connection, scope, path: name, objectId }),
          ),
          (file) => ({ name, contents: file.text }),
        );
      return (diff: FileDiffMetadata) =>
        Effect.runPromise(
          Effect.all(
            {
              oldFile: read(diff.prevName ?? diff.name, diff.prevObjectId),
              newFile: read(diff.name, diff.newObjectId),
            },
            { concurrency: 'unbounded' },
          ).pipe(
            Effect.tapError((error) =>
              Effect.sync(() => {
                if (!isReopening(diff))
                  notify({
                    title: 'Could not open the hidden lines',
                    description: fileVersionFailure(error),
                    type: 'error',
                  });
              }),
            ),
          ),
        );
    }),
);

export function useOpenHiddenLines(connection: Connection, scope: FilesScope) {
  return useAtomValue(openHiddenLines({ connection, scope }));
}
