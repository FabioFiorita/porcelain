import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import {
  clientWorktreeRead,
  retainRead,
} from '../../../shared/api/worktree-read.ts';
import { Effect } from 'effect';
import {
  FileTooLargeError,
  UnsupportedTextError,
} from '@porcelain/files/errors';

function unreadableFile(error: unknown) {
  if (error instanceof UnsupportedTextError)
    return {
      kind: 'unreadable' as const,
      reason: 'This file is binary or uses an unsupported text encoding.',
    };
  if (error instanceof FileTooLargeError)
    return {
      kind: 'too-large' as const,
      reason: 'This file is too large to display as text.',
    };
  return null;
}

const textRead = (
  { connection, scope, path }: WorktreeSelection & { path: string },
  part?: 'start',
) =>
  clientWorktreeRead(
    { connection, scope },
    ['text', path, ...(part ? [part] : [])],
    (api) =>
      api.files
        .readTextFile({
          params: { worktreeId: scope.worktreeId },
          query: { path, ...(part ? { part } : {}) },
        })
        .pipe(
          Effect.catch((error) => {
            const unreadable = unreadableFile(error);
            return unreadable ? Effect.succeed(unreadable) : Effect.fail(error);
          }),
        ),
    (answer) =>
      'reason' in answer ||
      (answer.worktreeId === scope.worktreeId && answer.path === path),
    { paths: [path], refresh: 'after-settling' },
  ).pipe(retainRead);

export const readTextFile = Atom.family(
  (file: WorktreeSelection & { path: string }) => textRead(file),
);

export const readTextFileStart = Atom.family(
  (file: WorktreeSelection & { path: string }) => textRead(file, 'start'),
);
