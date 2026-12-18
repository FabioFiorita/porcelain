import { Context, Effect, Exit, Layer, Ref, Scope } from 'effect';
import { GitActionReceiptStore } from '@porcelain/git-actions/ports';
import { type BeginGitActionInput } from '@porcelain/git-actions/models';
import { InterruptGitActionService } from '@porcelain/git-actions/services';
import { FindProjectService } from '@porcelain/projects/services';
import { GitActionQueueRunner } from '../ports/git-action-queue-runner.ts';
import { RunQueuedGitActionUseCasePort } from '../ports/run-queued-git-action-use-case-port.ts';
import { ApplicationClosedError } from './errors/application-closed-error.ts';
import { LaneKeys } from './lane-keys.ts';
import { Lanes } from './lanes.ts';

export class GitActionWorkflow extends Context.Service<
  GitActionWorkflow,
  {
    readonly execute: (input: BeginGitActionInput) => Effect.Effect<void>;
    readonly recover: () => Effect.Effect<void>;
    readonly stop: () => Effect.Effect<void>;
  }
>()('@porcelain/server/GitActionWorkflow') {
  static readonly layer = Layer.effectContext(
    Effect.gen(function* () {
      const receipts = yield* GitActionReceiptStore;
      const interrupt = yield* InterruptGitActionService;
      const findProject = yield* FindProjectService;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const queued = yield* RunQueuedGitActionUseCasePort;
      const scope = yield* Scope.make();
      const stopped = yield* Ref.make(false);
      const stop = Effect.fn('GitActionWorkflow.stop')(function* () {
        yield* Ref.set(stopped, true);
        yield* Scope.close(scope, Exit.void);
      });
      yield* Effect.addFinalizer(() => stop());
      const execute = Effect.fn('GitActionWorkflow.execute')(function* (
        input: BeginGitActionInput,
      ) {
        if (yield* Ref.get(stopped))
          return yield* Effect.die(new ApplicationClosedError());
        yield* queued
          .execute(input)
          .pipe(Effect.interruptible, Effect.forkIn(scope), Effect.asVoid);
      });
      const recover = Effect.fn('GitActionWorkflow.recover')(function* () {
        for (const receipt of yield* receipts.running()) {
          const { requestId, projectId, worktreeId } = receipt;
          const found = yield* lanes.run(keys.inventory(), 'read', () =>
            findProject.execute({ projectId }),
          );
          if (found.kind === 'missing') continue;
          const worktree = {
            id: worktreeId,
            projectId,
            repositoryId: found.project.repositoryIdentity,
          };
          yield* lanes.run(keys.receipts(worktree), 'write', () =>
            interrupt.execute({ requestId }).pipe(Effect.orDie),
          );
        }
      });
      return Context.make(GitActionWorkflow, { execute, recover, stop }).pipe(
        Context.add(GitActionQueueRunner, { execute }),
      );
    }),
  );
}
