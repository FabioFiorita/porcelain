import { Context, DateTime, Duration, Effect, Layer, Scope } from 'effect';
import type {
  WalkthroughActivity,
  WalkthroughJob,
  WalkthroughEvidence,
  WalkthroughProgress,
  WalkthroughRun,
} from '../models/walkthrough.ts';
import { EvidenceReader } from '../ports/evidence-reader.ts';
import { TranscriptReader } from '../ports/transcript-reader.ts';
import { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
import { WalkthroughStore } from '../ports/walkthrough-store.ts';
import { WalkthroughWriter } from '../ports/walkthrough-writer.ts';

import { qualifyWalkthrough } from '../rules/qualify-walkthrough.ts';
const ACTIVITY_INTERVAL = Duration.seconds(1);
export class WriteWalkthroughService extends Context.Service<
  WriteWalkthroughService,
  {
    readonly execute: (
      job: WalkthroughJob,
      changed: (activity?: WalkthroughActivity) => Effect.Effect<void>,
    ) => Effect.Effect<WalkthroughRun>;
  }
>()('@porcelain/walkthroughs/WriteWalkthroughService') {
  static readonly layer = Layer.effect(
    WriteWalkthroughService,
    Effect.gen(function* () {
      const store = yield* WalkthroughStore;
      const writer = yield* WalkthroughWriter;
      const transcripts = yield* TranscriptReader;
      const evidenceReader = yield* EvidenceReader;
      return {
        execute: Effect.fn('WriteWalkthroughService.execute')(function* (
          job: WalkthroughJob,
          changed: (activity?: WalkthroughActivity) => Effect.Effect<void>,
        ) {
          const scope = yield* Scope.Scope;
          let run: WalkthroughRun = {
            ...job.run,
            state: { status: 'running' },
          };
          let activity: WalkthroughActivity | undefined;
          let announcing = false;
          const reportActivity = Effect.fn(
            'WriteWalkthroughService.reportActivity',
          )(function* (message: string) {
            const at = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso));
            activity = { runId: run.id, at, message };
            if (announcing) return;
            announcing = true;
            yield* Effect.forkIn(
              Effect.sleep(ACTIVITY_INTERVAL).pipe(
                Effect.andThen(
                  Effect.suspend(() => {
                    announcing = false;
                    return changed(activity);
                  }),
                ),
              ),
              scope,
            );
          });
          const record = Effect.fn('WriteWalkthroughService.record')(function* (
            stage: WalkthroughProgress['stage'],
            message: string,
          ) {
            const at = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso));
            run = {
              ...run,
              progress: [...(run.progress ?? []), { stage, at, message }],
            };
            yield* store.save(run);
            yield* changed();
          });
          yield* Effect.gen(function* () {
            yield* record(
              'evidence',
              run.pullRequestNumber === undefined
                ? 'No pull request is attached. Continuing without pull request evidence.'
                : 'Reading existing pull request evidence and checks.',
            );
            const evidence: WalkthroughEvidence =
              run.pullRequestNumber !== undefined &&
              run.pullRequestRepository !== undefined
                ? yield* evidenceReader.read({
                    projectId: run.projectId,
                    headOid: run.headOid,
                    baseRef: run.baseRef,
                    worktreePath: job.worktreePath,
                    number: run.pullRequestNumber,
                    repository: run.pullRequestRepository,
                  })
                : {
                    title: '',
                    body: '',
                    checks: undefined,
                    assets: [],
                    unavailable:
                      run.pullRequestNumber === undefined
                        ? undefined
                        : 'github_unavailable',
                  };
            run = { ...run, evidenceUnavailable: evidence.unavailable };
            yield* store.saveAssets(run.id, evidence.assets);
            const unavailable =
              evidence.unavailable === undefined
                ? undefined
                : {
                    head_mismatch: 'The pull request is at another commit.',
                    github_account:
                      'No GitHub account is selected for this project.',
                    github_unavailable: 'Pull request evidence is unavailable.',
                  }[evidence.unavailable];
            yield* record(
              'transcript',
              unavailable
                ? `${unavailable} Continuing without pull request evidence. Reading the coding conversation.`
                : `Collected ${evidence.assets.length} evidence assets. Reading the coding conversation.`,
            );
            const profile =
              run.writer.profile === undefined
                ? undefined
                : (yield* store.readProfiles()).find(
                    (entry) =>
                      entry.id === run.writer.profile &&
                      entry.provider === run.writer.provider,
                  );
            if (run.writer.profile !== undefined && !profile)
              return yield* new WalkthroughFailedError({
                kind: 'other',
                message:
                  'The selected profile was removed. Choose another writer in walkthrough settings.',
              });
            const transcript = yield* transcripts.read(
              {
                worktreePath: job.worktreePath,
                branch: run.branch,
                pullRequest:
                  run.pullRequestNumber === undefined ||
                  run.pullRequestRepository === undefined
                    ? undefined
                    : {
                        ...run.pullRequestRepository,
                        number: run.pullRequestNumber,
                      },
              },
              profile,
            );
            yield* record(
              'writing',
              `${run.writer.provider === 'codex' ? 'Codex' : 'Claude'} is writing the walkthrough from the captured change.`,
            );
            const result = yield* writer.write({
              ...job,
              evidence,
              transcript,
              recordSession: (sessionId) => {
                run = { ...run, sessionId };
                return store.save(run);
              },
              reportActivity,
            });
            yield* record(
              'validating',
              'Checking the written walkthrough against the captured change.',
            );
            const content = qualifyWalkthrough(result.content, job, evidence);
            if (content.stops.length === 0)
              return yield* new WalkthroughFailedError({
                kind: 'unusable_output',
                message: 'The writer returned a walkthrough without steps.',
              });
            run = {
              ...run,
              sessionId: result.sessionId,
              state: {
                status: 'ready',
                content,
                writtenAt: yield* DateTime.now.pipe(
                  Effect.map(DateTime.formatIso),
                ),
                durationMs: result.durationMs,
                costUsd: result.costUsd,
              },
            };
            yield* record('ready', 'Walkthrough written and saved.');
          }).pipe(
            Effect.catch(
              Effect.fn('WriteWalkthroughService.fail')(function* (failure) {
                run = {
                  ...run,
                  state: {
                    status: 'failed',
                    failure: { kind: failure.kind, message: failure.message },
                  },
                };
                yield* record('failed', failure.message);
              }),
            ),
          );
          return run;
        }, Effect.scoped),
      };
    }),
  );
}
