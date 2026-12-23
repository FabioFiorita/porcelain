import { type GitIoFailure } from '@porcelain/git/errors';
import {
  type WorktreeRead,
  type WorktreeWrite,
} from '@porcelain/effects/worktree';
import { Context, Effect, Layer } from 'effect';
import type { RemoteMove } from '../models/remote-check.ts';
import { RemoteChecker } from '../ports/remote-checker.ts';

export class RecordRemoteMoveService extends Context.Service<
  RecordRemoteMoveService,
  {
    readonly execute: (
      input: RemoteMove,
    ) => Effect.Effect<void, GitIoFailure, WorktreeRead | WorktreeWrite>;
  }
>()('@porcelain/git-actions/RecordRemoteMoveService') {
  static readonly layer = Layer.effect(
    RecordRemoteMoveService,
    Effect.map(RemoteChecker, (checker) => ({
      execute: Effect.fn('RecordRemoteMoveService.execute')((input) =>
        checker.record(input),
      ),
    })),
  );
}
