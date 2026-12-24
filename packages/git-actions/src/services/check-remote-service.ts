import { type GitIoFailure } from '@porcelain/git/errors';
import {
  type WorktreeRead,
  type WorktreeWrite,
} from '@porcelain/effects/worktree';
import { Context, Effect, Layer } from 'effect';
import type { RemoteCheck } from '../models/remote-check.ts';
import { RemoteChecker } from '../ports/remote-checker.ts';

export class CheckRemoteService extends Context.Service<
  CheckRemoteService,
  {
    readonly execute: (input: {
      worktreeId: string;
    }) => Effect.Effect<
      RemoteCheck,
      GitIoFailure,
      WorktreeRead | WorktreeWrite
    >;
  }
>()('@porcelain/git-actions/CheckRemoteService') {
  static readonly layer = Layer.effect(
    CheckRemoteService,
    Effect.map(RemoteChecker, (checker) => ({
      execute: Effect.fn('CheckRemoteService.execute')((input) =>
        checker.check(input),
      ),
    })),
  );
}
