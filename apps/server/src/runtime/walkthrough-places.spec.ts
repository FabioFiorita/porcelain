import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Deferred, Effect, Layer, ManagedRuntime } from 'effect';
import { NodeServices } from '@effect/platform-node';
import { expect, it } from 'vite-plus/test';
import { storageLayer } from '@porcelain/storage';
import { WalkthroughStore } from '@porcelain/walkthroughs/ports';
import {
  AnswerWalkthroughMessageService,
  BeginWalkthroughService,
  WriteWalkthroughService,
} from '@porcelain/walkthroughs/services';
import { AnnounceWalkthroughUseCasePort } from '../ports/announce-walkthrough-use-case-port.ts';
import { NotifyWalkthroughReadyUseCasePort } from '../ports/notify-walkthrough-ready-use-case-port.ts';
import { WalkthroughAnswerQueue } from '../ports/walkthrough-answer-queue.ts';
import { LaneOptions } from '../ports/lane-options.ts';
import { LaneKeys } from './lane-keys.ts';
import { Lanes } from './lanes.ts';
import { WalkthroughWorkflow } from './walkthrough-workflow.ts';

it('writes three walkthroughs at once, one per worktree, keeps settings and answers going meanwhile and tells the phone about each one that is ready', async ({
  onTestFinished,
}) => {
  const folder = await mkdtemp(join(temporaryRoot, 'walkthrough-places-'));
  onTestFinished(() => rm(folder, { recursive: true, force: true }));
  const started: string[] = [];
  const notified: string[] = [];
  const finish = new Map<string, Deferred.Deferred<void>>();
  let answers = 0;
  const lanes = Layer.mergeAll(
    LaneKeys.layer,
    Lanes.layer.pipe(
      Layer.provide(
        Layer.succeed(LaneOptions, {
          deadlineMs: 1000,
          readCapacity: 2,
          consistency: { execute: () => Effect.void },
        }),
      ),
    ),
  );
  const runtime = ManagedRuntime.make(
    WalkthroughWorkflow.layer.pipe(
      Layer.provideMerge(BeginWalkthroughService.layer),
      Layer.provideMerge(
        Layer.mergeAll(
          lanes,
          storageLayer(join(folder, 'data'), {
            busyTimeoutMs: 5000,
          }).pipe(Layer.provide(NodeServices.layer)),
          Layer.succeed(WriteWalkthroughService, {
            execute: ({ run }) =>
              Effect.gen(function* () {
                const finished = yield* Deferred.make<void>();
                finish.set(run.id, finished);
                started.push(run.id);
                yield* Deferred.await(finished);
                return {
                  ...run,
                  state:
                    run.id === 'two'
                      ? {
                          status: 'failed',
                          failure: { kind: 'other', message: 'Stopped.' },
                        }
                      : {
                          status: 'ready',
                          content: {
                            version: 2,
                            title: '',
                            facts: [],
                            summary: '',
                            stops: [],
                          },
                          writtenAt: '2026-11-09T00:00:00.000Z',
                          durationMs: 1,
                        },
                };
              }),
          }),
          Layer.succeed(AnswerWalkthroughMessageService, {
            execute: () =>
              Effect.sync(() => {
                answers += 1;
                return undefined;
              }),
          }),
          Layer.succeed(AnnounceWalkthroughUseCasePort, {
            execute: () => Effect.void,
          }),
          Layer.succeed(NotifyWalkthroughReadyUseCasePort, {
            execute: ({ run }) =>
              Effect.sync(() => {
                notified.push(run.worktreeId);
              }),
          }),
        ),
      ),
    ),
  );
  onTestFinished(() => runtime.dispose());
  const queue = (id: string, worktreeId: string) =>
    runtime.runPromise(
      Effect.gen(function* () {
        const store = yield* WalkthroughStore;
        yield* store.accept({
          run: {
            id,
            projectId: 'project',
            worktreeId,
            baseOid: 'a'.repeat(40),
            baseRef: 'refs/heads/main',
            contentTreeOid: id,
            includesUncommitted: false,
            headOid: 'b'.repeat(40),
            writer: { provider: 'claude', model: 'opus', effort: 'high' },
            createdAt: '2026-11-09T00:00:00.000Z',
            state: { status: 'queued' },
          },
          worktreePath: folder,
          patch: '',
          files: [],
        });
        const workflow = yield* WalkthroughWorkflow;
        yield* workflow.execute({ id, worktreeId });
      }),
    );
  const end = async (id: string) => {
    const finished = finish.get(id);
    if (finished === undefined) throw new Error(`${id} has not started`);
    await runtime.runPromise(Deferred.succeed(finished, undefined));
  };

  await queue('one', 'worktree-one');
  await expect.poll(() => started).toEqual(['one']);
  await queue('one-again', 'worktree-one');
  await queue('two', 'worktree-two');
  await queue('three', 'worktree-three');
  await queue('four', 'worktree-four');
  await expect.poll(() => started).toHaveLength(3);
  expect(started.toSorted()).toEqual(['one', 'three', 'two']);

  await runtime.runPromise(
    Effect.gen(function* () {
      const keys = yield* LaneKeys;
      yield* (yield* Lanes).run(
        keys.walkthroughs(),
        'write',
        () => Effect.void,
      );
      yield* (yield* WalkthroughAnswerQueue).execute();
    }),
  );
  await expect.poll(() => answers).toBe(1);
  expect(started).toHaveLength(3);

  await end('two');
  await expect.poll(() => started).toHaveLength(4);
  expect(started).toContain('four');
  await end('one');
  await expect.poll(() => started).toHaveLength(5);
  expect(started).toContain('one-again');
  await expect.poll(() => notified).toEqual(['worktree-one']);
});
