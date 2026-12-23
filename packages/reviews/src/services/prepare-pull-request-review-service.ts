import { Context, Effect, Layer } from 'effect';
import { PullRequestReviewFailedError } from '../errors/pull-request-review-failed-error.ts';
import { ReviewChangedError } from '../errors/review-changed-error.ts';
import type {
  DraftCommentView,
  PreparedReview,
  PullRequestComparison,
  ReviewVerdict,
} from '../models/draft-comment.ts';
import type { GitHubRepository } from '../models/pull-request.ts';
import { PullRequestReviewer } from '../ports/pull-request-reviewer.ts';
import { matchesGitHubPullRequest } from '../rules/github-account.ts';
import {
  planPullRequestReview,
  reviewDeciding,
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

export class PreparePullRequestReviewService extends Context.Service<
  PreparePullRequestReviewService,
  {
    readonly execute: (input: {
      readonly worktreeId: string;
      readonly target:
        | (GitHubRepository & {
            readonly account: string;
            readonly number: number;
          })
        | { readonly unavailable: string };
      readonly readOid: string;
      readonly comments: readonly DraftCommentView[];
      readonly confirmed: {
        readonly pullRequest: GitHubRepository & { readonly number: number };
        readonly comparison: PullRequestComparison;
        readonly verdict: ReviewVerdict;
        readonly summary: string;
        readonly bodies: Readonly<Record<string, string>>;
      };
    }) => Effect.Effect<
      PreparedReview,
      PullRequestReviewFailedError | ReviewChangedError
    >;
  }
>()('@porcelain/reviews/PreparePullRequestReviewService') {
  static readonly layer = Layer.effect(
    PreparePullRequestReviewService,
    Effect.gen(function* () {
      const reviewer = yield* PullRequestReviewer;
      return {
        execute: Effect.fn('PreparePullRequestReviewService.execute')(
          function* (input) {
            const { target, confirmed } = input;
            const drafts = input.comments.flatMap((comment) =>
              comment.publication.status === 'draft' &&
              Object.hasOwn(confirmed.bodies, comment.id)
                ? [{ ...comment, text: confirmed.bodies[comment.id]! }]
                : [],
            );
            const { verdict } = confirmed;
            if (
              drafts.length === 0 &&
              (verdict === 'comment' ||
                Object.keys(confirmed.bodies).length > 0)
            )
              return yield* new ReviewChangedError({
                message:
                  'There are no drafts left to post. Go back to see the current comments.',
              });
            if (
              drafts.length === 0 &&
              verdict === 'request-changes' &&
              !confirmed.summary.trim()
            )
              return yield* new PullRequestReviewFailedError({
                message:
                  'Say what should change, or add a comment, to request changes.',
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
            if (verdict !== 'comment') {
              const deciding = reviewDeciding({
                author: diff.author,
                account: target.account,
                headOid: diff.comparison.headOid,
                readOid: input.readOid,
              });
              if (deciding === 'own-pull-request')
                return yield* new PullRequestReviewFailedError({
                  message:
                    'GitHub does not let you approve or request changes on your own pull request.',
                });
              if (deciding === 'other-commit')
                return yield* new ReviewChangedError({
                  message:
                    'This worktree is not at the pull request’s latest commit. Read that commit here, then review it.',
                });
              const latest = yield* reviewer
                .decision(target)
                .pipe(
                  Effect.catchTag('GitHubReadError', () =>
                    failure('github-read'),
                  ),
                );
              if (
                latest?.verdict === verdict &&
                latest.commitId === diff.comparison.headOid
              )
                return yield* new PullRequestReviewFailedError({
                  message:
                    verdict === 'approve'
                      ? 'You already approved this commit on GitHub. Choose Comment to add more.'
                      : 'You already requested changes on this commit on GitHub. Choose Comment to add more.',
                });
            }
            const plan = planPullRequestReview(drafts, diff);
            return {
              worktreeId: input.worktreeId,
              target,
              commitId: diff.comparison.headOid,
              verdict,
              review: reviewPayload(plan, confirmed.summary),
            };
          },
        ),
      };
    }),
  );
}
