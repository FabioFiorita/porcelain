import { Lanes } from './lanes.ts';
import { LaneKeys } from './lane-keys.ts';
import {
  Context,
  DateTime,
  Effect,
  Exit,
  Layer,
  Scope,
  Semaphore,
} from 'effect';
import { WalkthroughStore } from '@porcelain/walkthroughs/ports';
import {
  WriteWalkthroughService,
  BeginWalkthroughService,
  AnswerWalkthroughMessageService,
} from '@porcelain/walkthroughs/services';
import {
  type QueuedWalkthrough,
  WalkthroughQueue,
} from '../ports/walkthrough-queue.ts';
import { WalkthroughAnswerQueue } from '../ports/walkthrough-answer-queue.ts';
import { NotifyWalkthroughReadyUseCasePort } from '../ports/notify-walkthrough-ready-use-case-port.ts';
import { AnnounceWalkthroughUseCasePort } from '../ports/announce-walkthrough-use-case-port.ts';

const WRITTEN_AT_ONCE = 3;
const PLACE_AND_WRITING_MS = 24 * 60 * 60 * 1000;

export class WalkthroughWorkflow extends Context.Service<
  WalkthroughWorkflow,
  {
    readonly execute: WalkthroughQueue['execute'];
    readonly recover: () => Effect.Effect<void>;
    readonly stop: () => Effect.Effect<void>;
  }
>()('@porcelain/server/WalkthroughWorkflow') {
  static readonly layer = Layer.effectContext(
    Effect.gen(function* () {
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      const store = yield* WalkthroughStore;
      const writer = yield* WriteWalkthroughService;
      const begin = yield* BeginWalkthroughService;
      const answers = yield* AnswerWalkthroughMessageService;
      const events = yield* AnnounceWalkthroughUseCasePort;
      const phones = yield* NotifyWalkthroughReadyUseCasePort;
      const scope = yield* Scope.make();
      const stop = Effect.fn('WalkthroughWorkflow.stop')(() =>
        Scope.close(scope, Exit.void),
      );
      yield* Effect.addFinalizer(() => stop());
      const writing = yield* Semaphore.make(WRITTEN_AT_ONCE);
      const execute = Effect.fn('WalkthroughWorkflow.execute')(function* ({
        id,
        worktreeId,
      }: QueuedWalkthrough) {
        yield* lanes
          .run(
            keys.walkthroughWriting(worktreeId),
            'write',
            () =>
              writing.withPermit(
                Effect.gen(function* () {
                  const job = yield* store.readJob(id);
                  if (job === undefined || !(yield* begin.execute(id))) return;
                  yield* events.execute({ worktreeId });
                  const written = yield* writer
                    .execute(job, (activity) =>
                      events.execute({
                        worktreeId,
                        ...(activity === undefined ? {} : { activity }),
                      }),
                    )
                    .pipe(Effect.ensuring(events.execute({ worktreeId })));
                  if (written.state.status === 'ready')
                    yield* phones
                      .execute({ run: written })
                      .pipe(Effect.forkIn(scope));
                }),
              ),
            { deadlineMs: PLACE_AND_WRITING_MS },
          )
          .pipe(Effect.interruptible, Effect.forkIn(scope), Effect.asVoid);
      });
      const answerNext = Effect.fn('WalkthroughWorkflow.answerNext')(
        function* () {
          yield* lanes.background(
            keys.walkthroughAnswers(),
            () =>
              answers
                .execute((worktreeId, activity) =>
                  events.execute({
                    worktreeId,
                    change: 'walkthrough-conversations',
                    activity,
                  }),
                )
                .pipe(
                  Effect.flatMap((worktreeId) =>
                    worktreeId === undefined
                      ? Effect.void
                      : events.execute({
                          worktreeId,
                          change: 'walkthrough-conversations',
                        }),
                  ),
                ),
            () => Effect.void,
            { deadlineMs: 7 * 60 * 1000 },
          );
        },
      );
      const recover = Effect.fn('WalkthroughWorkflow.recover')(function* () {
        const interrupted = yield* lanes.run(
          keys.walkthroughAnswers(),
          'write',
          () =>
            store.failAnswering({
              kind: 'other',
              message: 'This answer was interrupted. Ask again.',
            }),
        );
        for (const worktreeId of interrupted)
          yield* events.execute({
            worktreeId,
            change: 'walkthrough-conversations',
          });
        for (const job of yield* store.listPending()) {
          if (job.run.state.status === 'running') {
            const message =
              'The server stopped while this walkthrough was running. The interrupted writer was not restarted.';
            const at = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso));
            yield* lanes.run(keys.walkthroughs(), 'write', () =>
              store.save({
                ...job.run,
                progress: [
                  ...(job.run.progress ?? []),
                  { stage: 'failed', at, message },
                ],
                state: {
                  status: 'failed',
                  failure: {
                    kind: 'other',
                    message,
                  },
                },
              }),
            );
            yield* events.execute({
              worktreeId: job.run.worktreeId,
            });
          } else yield* execute(job.run);
        }
      });
      return Context.make(WalkthroughWorkflow, { execute, recover, stop }).pipe(
        Context.add(WalkthroughQueue, { execute }),
        Context.add(WalkthroughAnswerQueue, { execute: answerNext }),
      );
    }),
  );
}
