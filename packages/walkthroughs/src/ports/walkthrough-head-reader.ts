import { Context, type Effect } from 'effect';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { WorktreeRead } from '@porcelain/effects/worktree';
export interface WalkthroughHeadReader {
  readonly content: (input: {
    worktreeId: string;
    worktreePath: string;
    baseRef: string;
  }) => Effect.Effect<
    { baseOid: string; contentTreeOid: string } | undefined,
    GitIoFailure,
    WorktreeRead
  >;
  readonly files: (input: {
    worktreeId: string;
    worktreePath: string;
    commitOid: string;
    paths: readonly string[];
  }) => Effect.Effect<ReadonlyMap<string, string>, GitIoFailure, WorktreeRead>;
  readonly read: (input: {
    worktreeId: string;
  }) => Effect.Effect<
    { branch: string | undefined },
    GitIoFailure,
    WorktreeRead
  >;
}
export const WalkthroughHeadReader = Context.Service<
  '@porcelain/walkthroughs/WalkthroughHeadReader',
  WalkthroughHeadReader
>('@porcelain/walkthroughs/WalkthroughHeadReader');
