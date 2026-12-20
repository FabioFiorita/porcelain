import { Context, Effect, Exit, Layer, Ref, Scope } from 'effect';
import { type BeginGitActionInput } from '@porcelain/git-actions/models';
import { GitActionQueueRunner } from '../ports/git-action-queue-runner.ts';
import { RunQueuedGitActionUseCasePort } from '../ports/run-queued-git-action-use-case-port.ts';
import { ApplicationClosedError } from './errors/application-closed-error.ts';

export class GitActionWorkflow extends Context.Service<
  GitActionWorkflow,
  {
    readonly execute: (input: BeginGitActionInput) => Effect.Effect<void>;
    readonly stop: () => Effect.Effect<void>;
  }
>()('@porcelain/server/GitActionWorkflow') {
  static readonly layer = Layer.effectContext(
    Effect.gen(function* () {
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
      return Context.make(GitActionWorkflow, { execute, stop }).pipe(
        Context.add(GitActionQueueRunner, { execute }),
      );
    }),
  );
}
