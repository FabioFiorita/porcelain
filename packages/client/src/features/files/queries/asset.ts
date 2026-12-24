import { Effect } from 'effect';
import { porcelainClient } from '../../../shared/api/client.ts';
import { clientRuntime } from '../../../shared/api/runtime.ts';
import { Atom } from 'effect/reactivity';
import type {
  RuntimeConnection,
  WorktreeScope,
} from '../../../shared/api/connection.ts';
import { worktreeRead } from '../../../shared/api/worktree-read.ts';

export const readAsset = Atom.family(
  ({
    connection,
    scope,
    path,
    objectId,
  }: {
    connection: RuntimeConnection;
    scope: WorktreeScope;
    path: string;
    objectId?: string | undefined;
  }) =>
    worktreeRead(
      connection,
      scope,
      ['asset', path, objectId],
      Effect.gen(function* () {
        const client = yield* porcelainClient(connection);
        return yield* client.request((api) =>
          api.files.readFileAsset({
            params: { worktreeId: scope.worktreeId },
            query: { path, ...(objectId ? { objectId } : {}) },
          }),
        );
      }),
      clientRuntime(connection),
      [path],
    ),
);
