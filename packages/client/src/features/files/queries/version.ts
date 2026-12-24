import { Atom } from 'effect/reactivity';
import {
  ContentChangedError,
  FileTooLargeError,
} from '@porcelain/files/errors';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { clientWorktreeRead } from '../../../shared/api/worktree-read.ts';

export const readFileVersion = Atom.family(
  ({
    connection,
    scope,
    path,
    objectId,
  }: WorktreeSelection & { path: string; objectId: string }) =>
    clientWorktreeRead(
      { connection, scope },
      ['file-version', path, objectId],
      (api) =>
        api.files.readFileVersion({
          params: { worktreeId: scope.worktreeId },
          query: { path, objectId },
        }),
      (answer) =>
        answer.worktreeId === scope.worktreeId && answer.objectId === objectId,
    ),
);

export function fileVersionFailure(error: unknown) {
  if (error instanceof ContentChangedError)
    return 'This file has changed since this diff was read.';
  if (error instanceof FileTooLargeError)
    return 'This file is too large to open in full.';
  return 'Porcelain could not read the whole file. Try again.';
}
