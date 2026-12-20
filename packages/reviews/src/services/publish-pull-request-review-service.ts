import { Clock, Context, DateTime, Effect, Layer } from 'effect';
import { PullRequestReviewFailedError } from '../errors/pull-request-review-failed-error.ts';
import { ReviewChangedError } from '../errors/review-changed-error.ts';
import type {
  DraftCommentView,
  PostedReview,
  PullRequestComparison,
} from '../models/draft-comment.ts';
import type { GitHubRepository } from '../models/pull-request.ts';
import { DraftCommentStore } from '../ports/draft-comment-store.ts';
import { PullRequestReviewer } from '../ports/pull-request-reviewer.ts';
import { matchesGitHubPullRequest } from '../rules/github-account.ts';
import {
  planPullRequestReview,
  reviewPayload,
} from '../rules/draft-comments.ts';

function failure(problem: string) {
  return Effect.fail(
    new PullRequestReviewFailedError({
      message:
        problem === 'no-pull-request'
          ? 'This branch has no open pull request.'
          : problem === 'github-read'
            ? 'GitHub could not be read. Check your connection and try again.'
            : 'GitHub is not available for this project right now.',
    }),
  );
}

export class PublishPullRequestReviewService extends Context.Service<
  PublishPullRequestReviewService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly target:
        | (GitHubRepository & {
            readonly account: string;
            readonly number: number;
          })
        | { readonly unavailable: string };
      readonly comments: readonly DraftCommentView[];
      readonly confirmed: {
        readonly pullRequest: GitHubRepository & { readonly number: number };
        readonly comparison: PullRequestComparison;
        readonly summary: string;
        readonly bodies: Readonly<Record<string, string>>;
      };
    }) => Effect.Effect<
      PostedReview,
      PullRequestReviewFailedError | ReviewChangedError
    >;
  }
>()('@porcelain/reviews/PublishPullRequestReviewService') {
  static readonly layer = Layer.effect(
    PublishPullRequestReviewService,
    Effect.gen(function* () {
      const reviewer = yield* PullRequestReviewer;
      const store = yield* DraftCommentStore;
      const clock = yield* Clock.Clock;
      return {
        execute: Effect.fn('PublishPullRequestReviewService.execute')(
          function* (input) {
            const { target, confirmed } = input;
            const drafts = input.comments.flatMap((comment) =>
              comment.publication.status === 'draft' &&
              Object.hasOwn(confirmed.bodies, comment.id)
                ? [{ ...comment, text: confirmed.bodies[comment.id]! }]
                : [],
            );
            if (drafts.length === 0)
              return yield* new ReviewChangedError({
                message:
                  'There are no drafts left to post. Go back to see the current comments.',
              });
            if ('unavailable' in target)
              return yield* failure(target.unavailable);
            if (!matchesGitHubPullRequest(target, confirmed.pullRequest))
              return yield* new ReviewChangedError({
                message:
                  'The destination pull request changed. Go back and preview the review again.',
              });
            const diff = yield* reviewer
              .diff(target)
              .pipe(
                Effect.catchTag('GitHubReadError', () =>
                  failure('github-read'),
                ),
              );
            if (diff.comparison.headOid !== confirmed.comparison.headOid)
              return yield* new ReviewChangedError({
                message:
                  'The pull request has new commits since this preview. Review it again before posting.',
              });
            if (
              diff.comparison.baseRef !== confirmed.comparison.baseRef ||
              diff.comparison.mergeBaseOid !== confirmed.comparison.mergeBaseOid
            )
              return yield* new ReviewChangedError({
                message:
                  'The pull request base changed. Preview the review again before posting.',
              });
            const plan = planPullRequestReview(drafts, diff);
            const review = reviewPayload(plan, confirmed.summary);
            const posted = yield* reviewer.post({
              ...target,
              commitId: diff.comparison.headOid,
              body: review.body,
              comments: review.comments,
            });
            yield* store.markPublished({
              worktreeId: input.worktreeId,
              comments: review.published,
              url: posted.url,
              publishedAt: DateTime.formatIso(
                DateTime.makeUnsafe(yield* clock.currentTimeMillis),
              ),
            });
            return posted;
          },
        ),
      };
    }),
  );
}
