import { ChangeStatusReader } from '@porcelain/changes/ports';
import { Cause, Context, Effect, Layer } from 'effect';
import { FindProjectService } from '@porcelain/projects/services';
import { ReadChangeFingerprintsService } from '@porcelain/changes/services';
import {
  type BeginGitActionInput,
  type GitActionOutcome,
  type GitActionReceipt,
} from '@porcelain/git-actions/models';
import { reachedRemote, rewritesFiles } from '@porcelain/git-actions/rules';
import {
  ReadQueuedGitActionService,
  BeginGitActionService,
  FinishGitActionService,
  InterruptGitActionService,
  ReadGitActionReceiptService,
  RecordGitActionProgressService,
  RunGitActionService,
} from '@porcelain/git-actions/services';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { Logger } from '../../ports/logger.ts';
import { RunGitActionUseCaseOptions } from '../../ports/run-git-action-use-case-options.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { RemoteCheckSchedule } from '../../runtime/remote-check-schedule.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';

const DEADLINE_EXCEEDED: GitActionOutcome = {
  state: 'interrupted',
  reason: 'DEADLINE_EXCEEDED',
  refreshRequired: true,
};

export class RunQueuedGitActionUseCase extends Context.Service<
  RunQueuedGitActionUseCase,
  {
    readonly execute: (input: BeginGitActionInput) => Effect.Effect<void>;
  }
>()('@porcelain/server/RunQueuedGitActionUseCase') {
  static readonly layer = Layer.effect(
    RunQueuedGitActionUseCase,
    Effect.gen(function* () {
      const readQueued = yield* ReadQueuedGitActionService;
      const access = yield* WorktreeAccess;
      const remoteChecks = yield* RemoteCheckSchedule;
      const statusReader = yield* ChangeStatusReader;
      const readFingerprints = yield* ReadChangeFingerprintsService;
      const runAction = yield* RunGitActionService;
      const beginAction = yield* BeginGitActionService;
      const readReceipt = yield* ReadGitActionReceiptService;
      const recordProgress = yield* RecordGitActionProgressService;
      const finishAction = yield* FinishGitActionService;
      const interruptAction = yield* InterruptGitActionService;
      const events = yield* EventPublisher;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const findProject = yield* FindProjectService;
      const logger = yield* Logger;
      const options = yield* RunGitActionUseCaseOptions;
      const receiptWorktree = Effect.fn(
        'RunQueuedGitActionUseCase.receiptWorktree',
      )(function* (
        receipt: Pick<GitActionReceipt, 'projectId' | 'worktreeId'>,
      ) {
        const found = yield* lanes.run(keys.inventory(), 'read', () =>
          findProject.execute({ projectId: receipt.projectId }),
        );
        if (found.kind === 'missing') return;
        return {
          id: receipt.worktreeId,
          projectId: receipt.projectId,
          repositoryId: found.project.repositoryIdentity,
        };
      });
      const interrupt = Effect.fn('RunQueuedGitActionUseCase.interrupt')(
        function* (input: BeginGitActionInput, cause: Cause.Cause<unknown>) {
          const found = yield* readQueued.execute(input);
          if (found.kind === 'unavailable') return;
          const { receipt } = found;
          if (receipt.state !== 'running' && Cause.hasInterruptsOnly(cause))
            return;
          yield* Effect.sync(() =>
            logger.failure({
              kind: 'git-action',
              requestId: input.requestId,
              error: Cause.squash(cause),
            }),
          );
          if (receipt.state !== 'running') return;
          yield* interruptAction
            .execute({ requestId: input.requestId })
            .pipe(Effect.orDie);
        },
      );

      const interruptAdmitted = Effect.fn(
        'RunQueuedGitActionUseCase.interruptAdmitted',
      )(function* (input: BeginGitActionInput, cause: Cause.Cause<unknown>) {
        const queued = yield* readQueued.execute(input);
        if (queued.kind === 'unavailable') return;
        const { receipt } = queued;
        const worktree = yield* receiptWorktree(receipt);
        if (worktree === undefined) return;
        yield* lanes.finish(keys.receipts(worktree), () =>
          interrupt(input, cause),
        );
      });

      const perform = Effect.fn('RunQueuedGitActionUseCase.perform')(function* (
        input: BeginGitActionInput,
      ) {
        const queued = yield* readQueued.execute(input);
        if (queued.kind === 'unavailable' || queued.receipt.state !== 'running')
          return;
        const { receipt } = queued;
        const { requestId, acceptedAt } = input;
        yield* Effect.uninterruptibleMask((restore) =>
          restore(
            access.gitAction(
              receipt.worktreeId,
              {
                rewritesFiles: rewritesFiles(receipt.intent.action),
              },
              (worktree) =>
                Effect.uninterruptibleMask((restoreWrite) =>
                  Effect.gen(function* () {
                    const begun = yield* beginAction.execute({
                      requestId,
                      acceptedAt,
                    });
                    if (begun.kind === 'unavailable') {
                      return;
                    }
                    const { run } = begun;
                    const outcome = yield* restoreWrite(
                      Effect.gen(function* () {
                        const status =
                          run.target.kind === 'unchecked'
                            ? undefined
                            : yield* statusReader.readStatus({
                                worktreeId: run.worktreeId,
                              });
                        const changes =
                          status === undefined ||
                          run.target.kind === 'unchecked'
                            ? []
                            : (yield* readFingerprints.execute({
                                worktreeId: run.worktreeId,
                                comparisons: status.changes,
                                paths: run.target.paths,
                              })).changes;
                        const ran = yield* runAction.execute({
                          run,
                          changes,
                          omittedChanges: status?.omittedChanges ?? 0,
                          onProgress: (line) =>
                            Effect.gen(function* () {
                              const recorded = yield* recordProgress.execute({
                                requestId,
                                line,
                              });
                              if (recorded.kind === 'recorded')
                                yield* events.gitActionProgressed(
                                  recorded.receipt,
                                );
                            }),
                        });
                        return ran.outcome;
                      }).pipe(
                        Effect.timeoutOrElse({
                          duration: options.deadlineMs,
                          orElse: () => Effect.succeed(DEADLINE_EXCEEDED),
                        }),
                      ),
                    );
                    yield* finishAction
                      .execute({ requestId, outcome })
                      .pipe(Effect.orDie);
                    if (reachedRemote(receipt.intent.action, outcome))
                      yield* remoteChecks.reachedByPerson(
                        worktree.repositoryId,
                      );
                  }).pipe(
                    Effect.catchCause((cause) => interrupt(input, cause)),
                  ),
                ),
            ),
          ).pipe(Effect.catchCause((cause) => interruptAdmitted(input, cause))),
        );
      });

      return {
        execute: Effect.fn('RunQueuedGitActionUseCase.execute')(function* (
          input: BeginGitActionInput,
        ) {
          const before = yield* readQueued.execute(input);
          if (
            before.kind === 'unavailable' ||
            before.receipt.state !== 'running'
          )
            return;
          return yield* Effect.uninterruptibleMask((restore) =>
            Effect.gen(function* () {
              yield* restore(perform(input)).pipe(
                Effect.catchCause((cause) => interruptAdmitted(input, cause)),
              );
              const after = yield* readQueued.execute(input);
              if (after.kind === 'unavailable') return;
              const { receipt } = after;
              const worktree = yield* receiptWorktree(receipt);
              if (worktree === undefined) return;
              const view = yield* lanes.finish(keys.receipts(worktree), () =>
                readReceipt
                  .execute({
                    requestId: receipt.requestId,
                    worktreeId: receipt.worktreeId,
                  })
                  .pipe(Effect.orDie),
              );
              yield* events.gitActionChanged(view);
            }),
          );
        }),
      };
    }),
  );
}
