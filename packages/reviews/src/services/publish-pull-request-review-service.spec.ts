import { testClock } from '@porcelain/kernel/test-kit';
import { Clock, Effect, Exit, Layer } from 'effect';
import { describe, expect, it } from 'vite-plus/test';
import type { DraftCommentView } from '../models/draft-comment.ts';
import { DraftCommentStore } from '../ports/draft-comment-store.ts';
import {
  PullRequestReviewer,
  type PullRequestReviewer as Reviewer,
} from '../ports/pull-request-reviewer.ts';
import { InMemoryDraftCommentStore } from '../../spec/fakes/in-memory-draft-comment-store.ts';
import { PreparePullRequestReviewService } from './prepare-pull-request-review-service.ts';
import { PublishPullRequestReviewService } from './publish-pull-request-review-service.ts';

const worktreeId = 'w'.repeat(32);
const HEAD = 'c'.repeat(40);
const comparison = {
  headOid: HEAD,
  baseRef: 'main',
  mergeBaseOid: 'b'.repeat(40),
};
const target = { owner: 'acme', repo: 'notes', account: 'dev', number: 7 };
const PATCH = '@@ -0,0 +1,2 @@\n+export const a = 1;\n+export const b = 2;';

function stored(id: string, anchor: DraftCommentView['anchor']) {
  return {
    id,
    worktreeId,
    branch: 'feature/search',
    anchor,
    text: `draft ${id}`,
    headOid: HEAD,
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
    publication: { status: 'draft' as const },
  };
}

async function setup(
  headOid = HEAD,
  github: {
    author?: string;
    decided?: { verdict: 'approve' | 'request-changes'; commitId: string };
  } = {},
) {
  const store = new InMemoryDraftCommentStore();
  const inline = stored('inline', {
    kind: 'lines',
    path: 'src/a.ts',
    side: 'additions',
    start: 2,
    end: 2,
    text: 'export const b = 2;',
  });
  const step = stored('step', { kind: 'step', title: 'Search' });
  await Effect.runPromise(store.insert(inline));
  await Effect.runPromise(store.insert(step));
  const posted: Parameters<Reviewer['post']>[0][] = [];
  const reviewer: Reviewer = {
    diff: () =>
      Effect.succeed({
        author: github.author,
        comparison: { ...comparison, headOid },
        files: [{ path: 'src/a.ts', patch: PATCH }],
      }),
    openOfBranch: () => Effect.die('not read'),
    decision: () => Effect.succeed(github.decided),
    post: (input) =>
      Effect.sync(() => {
        posted.push(input);
        return {
          url: 'https://github.com/acme/notes/pull/7#pullrequestreview-9',
        };
      }),
  };
  const service = Effect.runSync(
    Effect.gen(function* () {
      const prepare = yield* PreparePullRequestReviewService;
      const publish = yield* PublishPullRequestReviewService;
      return {
        execute: (input: Parameters<typeof prepare.execute>[0]) =>
          Effect.flatMap(prepare.execute(input), publish.execute),
      };
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          PreparePullRequestReviewService.layer,
          PublishPullRequestReviewService.layer,
        ),
      ),
      Effect.provideService(DraftCommentStore, store),
      Effect.provideService(PullRequestReviewer, reviewer),
      Effect.provideService(
        Clock.Clock,
        await testClock('2026-11-25T12:00:00.000Z'),
      ),
    ),
  );
  const comments: DraftCommentView[] = [inline, step].map(
    ({ worktreeId: _w, branch: _b, ...comment }) => ({
      ...comment,
      outdated: false,
    }),
  );
  const preview = {
    pullRequest: target,
    comparison,
    verdict: 'comment' as const,
  };
  return { store, posted, service, comments, preview };
}

describe('preparing and publishing a review', () => {
  it('posts one review with the confirmed text and marks every draft published', async () => {
    const { store, posted, service, comments, preview } = await setup();
    const result = await Effect.runPromise(
      service.execute({
        worktreeId,
        target,
        readOid: HEAD,
        comments,
        confirmed: {
          ...preview,
          summary: 'Two notes.',
          bodies: { inline: 'Name this better.', step: 'Show no notes.' },
        },
      }),
    );
    expect(result.url).toBe(
      'https://github.com/acme/notes/pull/7#pullrequestreview-9',
    );
    expect(posted).toEqual([
      {
        ...target,
        commitId: HEAD,
        verdict: 'comment',
        body: 'Two notes.\n\n**Walkthrough step “Search”**\n\nShow no notes.',
        comments: [
          {
            path: 'src/a.ts',
            side: 'RIGHT',
            line: 2,
            body: 'Name this better.',
          },
        ],
      },
    ]);
    expect(
      (
        await Effect.runPromise(
          store.list({ worktreeId, branch: 'feature/search' }),
        )
      ).map(({ text, publication }) => ({ text, ...publication })),
    ).toEqual([
      {
        text: 'Name this better.',
        status: 'published',
        url: 'https://github.com/acme/notes/pull/7#pullrequestreview-9',
        publishedAt: '2026-11-25T12:00:00.000Z',
      },
      {
        text: 'Show no notes.',
        status: 'published',
        url: 'https://github.com/acme/notes/pull/7#pullrequestreview-9',
        publishedAt: '2026-11-25T12:00:00.000Z',
      },
    ]);
  });

  it('refuses to post when the pull request moved after the preview', async () => {
    const { store, posted, service, comments, preview } = await setup(
      'd'.repeat(40),
    );
    const exit = await Effect.runPromiseExit(
      service.execute({
        worktreeId,
        target,
        readOid: HEAD,
        comments,
        confirmed: {
          ...preview,
          summary: '',
          bodies: { inline: 'x', step: 'y' },
        },
      }),
    );
    expect(Exit.isFailure(exit)).toBe(true);
    expect(JSON.stringify(exit)).toContain('ReviewChangedError');
    expect(posted).toEqual([]);
    expect(
      (
        await Effect.runPromise(
          store.list({ worktreeId, branch: 'feature/search' }),
        )
      ).every((comment) => comment.publication.status === 'draft'),
    ).toBe(true);
  });

  it('refuses when none of the confirmed ids are open drafts', async () => {
    const { posted, service, comments, preview } = await setup();
    const exit = await Effect.runPromiseExit(
      service.execute({
        worktreeId,
        target,
        readOid: HEAD,
        comments,
        confirmed: {
          ...preview,
          summary: '',
          bodies: { invented: 'z' },
        },
      }),
    );
    expect(JSON.stringify(exit)).toContain('There are no drafts left to post.');
    expect(posted).toEqual([]);
  });

  it('refuses with a plain message when the branch has no open pull request, posting nothing', async () => {
    const { posted, service, comments, preview } = await setup();
    const exit = await Effect.runPromiseExit(
      service.execute({
        worktreeId,
        target: { unavailable: 'no-pull-request' },
        readOid: HEAD,
        comments,
        confirmed: {
          ...preview,
          summary: '',
          bodies: { inline: 'x', step: 'y' },
        },
      }),
    );
    expect(JSON.stringify(exit)).toContain('PullRequestReviewFailedError');
    expect(JSON.stringify(exit)).toContain(
      'This branch has no open pull request.',
    );
    expect(posted).toEqual([]);
  });

  const decide = (
    { service, preview, comments }: Awaited<ReturnType<typeof setup>>,
    verdict: 'approve' | 'request-changes',
    given: { summary?: string; bodies?: Record<string, string> } = {},
    readOid = HEAD,
  ) =>
    Effect.runPromiseExit(
      service.execute({
        worktreeId,
        target,
        readOid,
        comments,
        confirmed: { ...preview, verdict, summary: '', bodies: {}, ...given },
      }),
    );

  it('approves without comments, for the commit that was read', async () => {
    const review = await setup();
    expect(Exit.isSuccess(await decide(review, 'approve'))).toBe(true);
    expect(review.posted).toEqual([
      { ...target, commitId: HEAD, verdict: 'approve', body: '', comments: [] },
    ]);
  });

  it.each([
    [
      'the worktree is at another commit',
      () => setup(),
      'e'.repeat(40),
      'not at the pull request’s latest commit',
    ],
    [
      'the pull request moved on',
      () => setup('d'.repeat(40)),
      HEAD,
      'has new commits since this preview',
    ],
    [
      'the pull request is the reviewer’s own',
      () => setup(HEAD, { author: 'Dev' }),
      HEAD,
      'on your own pull request',
    ],
    [
      'GitHub already has the approval',
      () => setup(HEAD, { decided: { verdict: 'approve', commitId: HEAD } }),
      HEAD,
      'already approved this commit',
    ],
  ])('sends no approval when %s', async (_, prepare, readOid, message) => {
    const review = await prepare();
    const exit = await decide(review, 'approve', {}, readOid);
    expect(JSON.stringify(exit)).toContain(message);
    expect(review.posted).toEqual([]);
  });

  it('approves a new commit after an earlier approval', async () => {
    const review = await setup(HEAD, {
      decided: { verdict: 'approve', commitId: 'd'.repeat(40) },
    });
    expect(Exit.isSuccess(await decide(review, 'approve'))).toBe(true);
  });

  it('needs words or a comment to request changes', async () => {
    const review = await setup();
    expect(JSON.stringify(await decide(review, 'request-changes'))).toContain(
      'Say what should change',
    );
    expect(review.posted).toEqual([]);
    await decide(review, 'request-changes', { bodies: { inline: 'Rename.' } });
    await decide(review, 'request-changes', { summary: 'Rename it.' });
    expect(review.posted.map(({ verdict, body }) => [verdict, body])).toEqual([
      ['request-changes', '1 inline comment.'],
      ['request-changes', 'Rename it.'],
    ]);
  });
});
