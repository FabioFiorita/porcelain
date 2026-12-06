import { NodeServices } from '@effect/platform-node';
import { ChangeStatusReader } from '@porcelain/changes/ports';
import { withReadLease } from '@porcelain/effects';
import { WorktreeNotFoundError } from '@porcelain/kernel/errors';
import { Cause, Deferred, Effect, Exit, Fiber } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import { gitChangeStatusReaderLayer } from './git-change-status-reader.ts';
import type { OpenInspection } from './inspection-checkouts.ts';

const leaveFirstReader = (turns: number) =>
  Effect.gen(function* () {
    const opened = yield* Deferred.make<void>();
    const open: OpenInspection = () =>
      Deferred.await(opened).pipe(
        Effect.andThen(Effect.fail(new WorktreeNotFoundError())),
      );
    return yield* Effect.gen(function* () {
      const reader = yield* ChangeStatusReader;
      const read = withReadLease(
        'worktree',
        reader.readStatus({ worktreeId: 'worktree' }),
      );
      const first = yield* Effect.forkChild(read, { startImmediately: true });
      for (let turn = 0; turn < turns; turn++) yield* Effect.yieldNow;
      const second = yield* Effect.forkChild(read, { startImmediately: true });
      yield* Fiber.interrupt(first);
      yield* Deferred.succeed(opened, undefined);
      return yield* Fiber.await(second);
    }).pipe(Effect.provide(gitChangeStatusReaderLayer(open)));
  });

describe('GitChangeStatusReader', () => {
  it('keeps a shared status read admitted when the caller that started it leaves', async () => {
    const exits = await Effect.forEach(
      Array.from({ length: 30 }, (_, turns) => turns),
      leaveFirstReader,
    ).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);

    expect(
      exits.map((exit) =>
        Exit.isSuccess(exit)
          ? 'read'
          : Cause.hasDies(exit.cause)
            ? 'defect'
            : String(Cause.squash(exit.cause)),
      ),
    ).toEqual(
      Array.from({ length: 30 }, () => String(new WorktreeNotFoundError())),
    );
  });
});
