import { ChangeStatusReader } from '@porcelain/changes/ports';
import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { channel } from 'node:diagnostics_channel';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { NodeServices } from '@effect/platform-node';
import { Cause, Effect, Exit, Fiber, Layer, ManagedRuntime } from 'effect';
import { expect, it, onTestFinished } from 'vite-plus/test';
import { storageLayer } from '@porcelain/storage';
import { SequentialIdSource } from '@porcelain/kernel/fakes';
import { IdSource } from '@porcelain/kernel/ports';
import { ReadTextFileService } from '@porcelain/files/services';
import type { ListedWorktree } from '@porcelain/projects/models';
import {
  InventoryStore,
  WorktreePresenceStore,
} from '@porcelain/projects/ports';
import { DraftCommentPublishedError } from '@porcelain/reviews/errors';
import {
  DraftCommentStore,
  PullRequestReviewer,
} from '@porcelain/reviews/ports';
import {
  EditDraftCommentService,
  ListCommentedPathsService,
  ListDraftCommentsService,
  PreparePullRequestReviewService,
  PublishPullRequestReviewService,
  SaveDraftCommentService,
} from '@porcelain/reviews/services';
import { record } from '../../../spec/kit/session.ts';
import { RecordingEventPublisher } from '../../../spec/fakes/recording-event-publisher.ts';
import { CheckWorktreeUseCasePort } from '../../ports/check-worktree-use-case-port.ts';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LaneOptions } from '../../ports/lane-options.ts';
import { ListProjectPullRequestsUseCasePort } from '../../ports/list-project-pull-requests-use-case-port.ts';
import { ResolveProjectGitHubUseCasePort } from '../../ports/resolve-project-github-use-case-port.ts';
import { WorktreeConsistencyProbe } from '../../ports/worktree-consistency-probe.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { WorktreeAccess } from '../../runtime/worktree-access.ts';
import { ChangeCommentUseCase } from './change-comment.ts';
import { PublishCommentReviewUseCase } from './publish-comment-review.ts';

const worktree: ListedWorktree = {
  id: 'w'.repeat(32),
  projectId: 'project',
  repositoryId: 'repository',
  path: '/disposable',
  branch: 'refs/heads/feature/search',
  available: true,
  main: false,
  administrativeDirectory: '/disposable/.git',
  commonDirectory: '/disposable/.git',
  metadataIdentity: 'directory',
  repositoryIdentity: 'repository',
};
const BRANCH = 'feature/search';
const HEAD = 'c'.repeat(40);
const LINE = 'export const b = 2;';
const PATCH = `@@ -0,0 +1,2 @@\n+export const a = 1;\n+${LINE}`;
const REVIEW_URL = 'https://github.com/acme/notes/pull/7#pullrequestreview-9';
const operations = channel('porcelain:operation');

const review = {
  worktreeId: worktree.id,
  pullRequest: { owner: 'acme', repo: 'notes', number: 7 },
  comparison: {
    headOid: HEAD,
    baseRef: 'main',
    mergeBaseOid: 'b'.repeat(40),
  },
  verdict: 'comment' as const,
  summary: '',
  bodies: { inline: 'draft inline' },
};

async function heldPost() {
  const directory = await mkdtemp(
    join(temporaryRoot, 'publish-comment-review-'),
  );
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const storage = ManagedRuntime.make(
    storageLayer(directory, {
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  onTestFinished(() => storage.dispose());
  const store = await storage.runPromise(DraftCommentStore);
  await storage.runPromise(
    Effect.gen(function* () {
      yield* (yield* InventoryStore).save({
        id: worktree.projectId,
        name: 'notes',
        namedByOwner: false,
        commonDirectory: worktree.commonDirectory,
        repositoryIdentity: worktree.repositoryIdentity,
        available: true,
        position: 1,
      });
      yield* (yield* WorktreePresenceStore).save({
        rows: [
          {
            worktreeId: worktree.id,
            projectId: worktree.projectId,
            missingSince: undefined,
          },
        ],
      });
      yield* store.insert({
        id: 'inline',
        worktreeId: worktree.id,
        branch: BRANCH,
        anchor: {
          kind: 'lines',
          path: 'src/a.ts',
          side: 'additions',
          start: 2,
          end: 2,
          text: LINE,
        },
        text: 'draft inline',
        headOid: HEAD,
        createdAt: '2026-11-25T10:00:00.000Z',
        updatedAt: '2026-11-25T10:00:00.000Z',
        publication: { status: 'draft' },
      });
    }),
  );

  const posting = Promise.withResolvers<void>();
  const releasePost = Promise.withResolvers<void>();
  const posted: Parameters<PullRequestReviewer['post']>[0][] = [];
  const reviewer: PullRequestReviewer = {
    diff: () =>
      Effect.succeed({
        comparison: {
          headOid: HEAD,
          baseRef: 'main',
          mergeBaseOid: 'b'.repeat(40),
        },
        files: [{ path: 'src/a.ts', patch: PATCH }],
      }),
    decision: () => Effect.succeed(undefined),
    post: (input) =>
      Effect.promise(() => {
        posting.resolve();
        return releasePost.promise;
      }).pipe(
        Effect.map(() => {
          posted.push(input);
          return { url: REVIEW_URL };
        }),
      ),
  };

  const held = new Set<number>();
  const queuedBehindPost = Promise.withResolvers<void>();
  const listener = (message: unknown) => {
    const event = record(message);
    if (event.runner !== worktree.repositoryId) return;
    if (typeof event.operation !== 'number') return;
    if (event.phase === 'started') held.add(event.operation);
    if (event.phase === 'settled') held.delete(event.operation);
    if (event.phase === 'queued' && held.size > 0) queuedBehindPost.resolve();
  };
  operations.subscribe(listener);
  onTestFinished(() => {
    operations.unsubscribe(listener);
  });

  const events = new RecordingEventPublisher();
  const consistency = { execute: () => Effect.void };
  const ports = Layer.mergeAll(
    Lanes.layer.pipe(
      Layer.provide(
        Layer.succeed(LaneOptions, {
          readCapacity: 2,
          deadlineMs: 10000,
          consistency,
        }),
      ),
    ),
    LaneKeys.layer,
    Layer.succeed(CheckWorktreeUseCasePort, {
      execute: () => Effect.succeed(worktree),
    }),
    Layer.succeed(WorktreeConsistencyProbe, consistency),
    Layer.succeed(DraftCommentStore, store),
    Layer.succeed(PullRequestReviewer, reviewer),
    Layer.succeed(IdSource, new SequentialIdSource()),
    Layer.succeed(EventPublisher, events),
    Layer.succeed(ChangeStatusReader, {
      readStatus: () =>
        Effect.succeed({
          statusToken: 'status',
          headOid: HEAD,
          inProgress: undefined,
          mergeHeadOid: undefined,
          branch: { name: BRANCH, upstream: undefined, ahead: 0, behind: 0 },
          changes: [],
          omittedChanges: 0,
        }),
      readBranchName: () => Effect.die('not read'),
      readBranchDetails: () => Effect.die('not read'),
    }),
    Layer.succeed(ReadTextFileService, {
      execute: ({ path }) =>
        Effect.succeed({
          worktreeId: worktree.id,
          path,
          encoding: 'utf-8',
          byteLength: 0,
          text: `export const a = 1;\n${LINE}\n`,
          contentFingerprint: 'fingerprint',
        }),
    }),
    Layer.succeed(ResolveProjectGitHubUseCasePort, {
      execute: () =>
        Effect.succeed({
          repository: { owner: 'acme', repo: 'notes' },
          selection: {
            accounts: ['dev'],
            choice: { account: 'dev', source: 'detected' },
          },
        }),
    }),
    Layer.succeed(ListProjectPullRequestsUseCasePort, {
      execute: () =>
        Effect.succeed({
          kind: 'available',
          account: 'dev',
          pullRequests: [
            {
              number: 7,
              title: 'Search',
              url: 'https://github.com/acme/notes/pull/7',
              state: 'open',
              draft: false,
              headBranch: BRANCH,
              baseBranch: 'main',
              updatedAt: '2026-11-25T10:00:00.000Z',
              checksTruncated: false,
            },
          ],
          truncated: false,
          recentlyClosedSince: '2026-11-18T10:00:00.000Z',
        }),
    }),
  );
  const services = Layer.mergeAll(
    WorktreeAccess.layer,
    SaveDraftCommentService.layer,
    EditDraftCommentService.layer,
    ListDraftCommentsService.layer,
    ListCommentedPathsService.layer,
    PreparePullRequestReviewService.layer,
    PublishPullRequestReviewService.layer,
  ).pipe(Layer.provideMerge(ports));
  const application = Layer.mergeAll(
    ChangeCommentUseCase.layer,
    PublishCommentReviewUseCase.layer,
  ).pipe(Layer.provide(services));

  return {
    application,
    events,
    posted,
    posting,
    queuedBehindPost,
    releasePost,
    store,
  };
}

it('refuses an edit queued behind a review post and keeps the posted text', async () => {
  const { application, posted, posting, queuedBehindPost, releasePost, store } =
    await heldPost();
  await Effect.runPromise(
    Effect.gen(function* () {
      const publish = yield* PublishCommentReviewUseCase;
      const change = yield* ChangeCommentUseCase;
      const publication = yield* Effect.forkChild(publish.execute(review));
      yield* Effect.promise(() => posting.promise);
      const save = yield* Effect.forkChild(
        change.execute({
          kind: 'edit',
          worktreeId: worktree.id,
          commentId: 'inline',
          text: 'A later save',
        }),
      );
      yield* Effect.raceFirst(
        Effect.promise(() => queuedBehindPost.promise),
        Effect.asVoid(Fiber.await(save)),
      );
      releasePost.resolve();
      const answer = yield* Fiber.join(publication);
      const refused = yield* Fiber.await(save);
      expect(
        Exit.isFailure(refused) && Cause.squash(refused.cause),
      ).toBeInstanceOf(DraftCommentPublishedError);
      expect(answer.url).toBe(REVIEW_URL);
      expect(
        yield* store.find({ worktreeId: worktree.id, id: 'inline' }),
      ).toMatchObject({
        text: 'draft inline',
        publication: { status: 'published', url: REVIEW_URL },
      });
      expect(
        posted.map(({ comments }) => comments.map(({ body }) => body)),
      ).toEqual([['draft inline']]);
    }).pipe(Effect.provide(application)),
  );
});

it('marks the drafts posted when the client leaves while GitHub answers', async () => {
  const { application, events, posting, releasePost, store } = await heldPost();
  await Effect.runPromise(
    Effect.gen(function* () {
      const publish = yield* PublishCommentReviewUseCase;
      const publication = yield* Effect.forkChild(publish.execute(review));
      yield* Effect.promise(() => posting.promise);
      yield* Fiber.interrupt(publication);
      releasePost.resolve();
      yield* Effect.promise(() =>
        expect.poll(() => events.announcedChange(worktree.id)).toBe('comments'),
      );
      expect(
        yield* store.find({ worktreeId: worktree.id, id: 'inline' }),
      ).toMatchObject({
        publication: { status: 'published', url: REVIEW_URL },
      });
    }).pipe(Effect.provide(application)),
  );
});
