import { Cause, Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { ListDirectoryResponse } from '@porcelain/contracts/files';
import type {
  RuntimeConnection,
  WorktreeScope,
} from '../../../shared/api/connection.ts';
import {
  clientWorktreeRead,
  retainRead,
} from '../../../shared/api/worktree-read.ts';
import type { FilesScope } from '../rules/scope.ts';
import type { PinnedDirectoryState } from '../rules/file-preferences.ts';

export const readDirectory = Atom.family(
  ({
    connection,
    scope,
    path,
  }: {
    connection: RuntimeConnection;
    scope: WorktreeScope;
    path: string;
  }) =>
    clientWorktreeRead(
      { connection, scope },
      ['directory', path],
      (api) =>
        api.files.listDirectory({
          params: { worktreeId: scope.worktreeId },
          query: { path },
        }),
      (answer) => answer.worktreeId === scope.worktreeId,
      { paths: [path], refresh: 'after-settling' },
    ).pipe(retainRead),
);

export type DirectorySelection = {
  connection: RuntimeConnection;
  scope: FilesScope;
  paths: readonly string[];
};
function directoryAtoms({ connection, scope, paths }: DirectorySelection) {
  return paths.map((path) => readDirectory({ connection, scope, path }));
}
export const readDirectories = Atom.family((selection: DirectorySelection) =>
  Atom.make((get) => directoryAtoms(selection).map((atom) => get(atom))),
);
export const refreshDirectories = Atom.family((selection: DirectorySelection) =>
  Atom.fnSync((_: void, get) => {
    for (const atom of directoryAtoms(selection)) get.refresh(atom);
  }),
);

export type DirectoryListing = {
  readonly directories: readonly ListDirectoryResponse[];
  readonly states: readonly PinnedDirectoryState[];
  readonly pending: boolean;
  readonly failure: string | undefined;
};

export const directoryListing = Atom.family((selection: DirectorySelection) =>
  Atom.readable((get): DirectoryListing => {
    const results = get(readDirectories(selection));
    const failed = results.find(AsyncResult.isFailure);
    const error = failed && Cause.squash(failed.cause);
    return {
      directories: results.flatMap((result) =>
        Option.toArray(AsyncResult.value(result)),
      ),
      states: results.map((result, index): PinnedDirectoryState => {
        const path = selection.paths[index] ?? '';
        const value = Option.getOrUndefined(AsyncResult.value(result));
        if (value)
          return {
            path,
            status: 'loaded',
            entries: value.entries,
            omitted: value.omitted,
          };
        return {
          path,
          status: AsyncResult.isFailure(result) ? 'unavailable' : 'loading',
        };
      }),
      pending: results.some(
        (result) => AsyncResult.isInitial(result) || result.waiting,
      ),
      failure:
        failed === undefined
          ? undefined
          : error instanceof Error
            ? error.message
            : 'Some folders could not be loaded. Try again.',
    };
  }),
);
