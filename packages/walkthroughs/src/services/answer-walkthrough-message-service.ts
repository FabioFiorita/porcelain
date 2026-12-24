import { Context, DateTime, Effect, Layer } from 'effect';
import { ResolveWalkthroughWriterService } from './resolve-walkthrough-writer-service.ts';
import { WalkthroughStore } from '../ports/walkthrough-store.ts';
import { WalkthroughWriter } from '../ports/walkthrough-writer.ts';
import { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
import type { WalkthroughActivity } from '../models/walkthrough.ts';
import { activityReporter } from './activity-reporter.ts';
export class AnswerWalkthroughMessageService extends Context.Service<
  AnswerWalkthroughMessageService,
  {
    readonly execute: (
      working: (
        worktreeId: string,
        activity: WalkthroughActivity,
      ) => Effect.Effect<void>,
    ) => Effect.Effect<string | undefined>;
  }
>()('@porcelain/walkthroughs/AnswerWalkthroughMessageService') {
  static readonly layer = Layer.effect(
    AnswerWalkthroughMessageService,
    Effect.gen(function* () {
      const store = yield* WalkthroughStore;
      const writer = yield* WalkthroughWriter;
      const resolveWriter = yield* ResolveWalkthroughWriterService;
      return {
        execute: Effect.fn('AnswerWalkthroughMessageService.execute')(
          function* (working) {
            const message = yield* store.readOldestAnswering();
            if (message === undefined) return undefined;
            yield* Effect.gen(function* () {
              const job = yield* store.readJob(message.runId);
              if (job === undefined || job.run.state.status !== 'ready')
                return yield* new WalkthroughFailedError({
                  kind: 'other',
                  message: 'This walkthrough is no longer available.',
                });
              const choice = yield* resolveWriter.execute({
                projectId: job.run.projectId,
                writer: message.writer,
              });
              const sameModel =
                choice.profile === job.run.writer.profile &&
                choice.provider === job.run.writer.provider &&
                choice.model === job.run.writer.model;
              const earlier = (yield* store.listMessages(
                message.worktreeId,
              )).flatMap(({ runId, stopTitle, text, answer }) =>
                runId === message.runId &&
                stopTitle === message.stopTitle &&
                answer.status === 'answered'
                  ? [{ question: text, answer: answer.text }]
                  : [],
              );
              const result = yield* writer.answer({
                run: {
                  ...job.run,
                  writer: choice,
                  sessionId: sameModel ? job.run.sessionId : undefined,
                },
                content: job.run.state.content,
                worktreePath: job.worktreePath,
                patch: job.patch,
                omittedFiles: job.omittedFiles,
                stopTitle: message.stopTitle,
                text: message.text,
                earlier,
                reportActivity: yield* activityReporter(
                  { runId: message.runId, messageId: message.id },
                  (activity) => working(message.worktreeId, activity),
                ),
              });
              if (sameModel && result.sessionId !== job.run.sessionId)
                yield* store.save({ ...job.run, sessionId: result.sessionId });
              yield* store.settleAnswer(message.id, {
                status: 'answered',
                text: result.text,
                answeredAt: yield* DateTime.now.pipe(
                  Effect.map(DateTime.formatIso),
                ),
                durationMs: result.durationMs,
              });
            }).pipe(
              Effect.scoped,
              Effect.catch((failure) =>
                store.settleAnswer(message.id, {
                  status: 'failed',
                  failure: { kind: failure.kind, message: failure.message },
                }),
              ),
              Effect.onInterrupt(() =>
                store.settleAnswer(message.id, {
                  status: 'failed',
                  failure: {
                    kind: 'other',
                    message: 'This answer was interrupted. Ask again.',
                  },
                }),
              ),
            );
            return message.worktreeId;
          },
        ),
      };
    }),
  );
}
