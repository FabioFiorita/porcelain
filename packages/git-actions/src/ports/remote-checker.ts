import { type Effect, Context } from 'effect';
import type { WorktreeRead, WorktreeWrite } from '@porcelain/effects/worktree';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { RemoteCheck, RemoteMove } from '../models/remote-check.ts';

export interface RemoteChecker {
  check(input: {
    worktreeId: string;
  }): Effect.Effect<RemoteCheck, GitIoFailure, WorktreeRead | WorktreeWrite>;
  record(
    input: RemoteMove,
  ): Effect.Effect<void, GitIoFailure, WorktreeRead | WorktreeWrite>;
}

export const RemoteChecker = Context.Service<
  '@porcelain/git-actions/RemoteChecker',
  RemoteChecker
>('@porcelain/git-actions/RemoteChecker');
