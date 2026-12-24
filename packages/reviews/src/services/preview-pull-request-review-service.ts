import { Context, Effect, Layer } from 'effect';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import type { ReviewChangedError } from '../errors/review-changed-error.ts';
import type {
  DraftCommentView,
  PullRequestComparison,
  ReviewDeciding,
  ReviewPlan,
} from '../models/draft-comment.ts';
import type { GitHubRepository } from '../models/pull-request.ts';
import { PullRequestReviewer } from '../ports/pull-request-reviewer.ts';
import {
  planPullRequestReview,
  reviewDeciding,
} from '../rules/draft-comments.ts';

export class PreviewPullRequestReviewService extends Context.Service<
  PreviewPullRequestReviewService,
  {
    readonly execute: (input: {
      readonly target: GitHubRepository & {
        readonly account: string;
        readonly number: number;
      };
      readonly readOid: string;
      readonly comments: readonly DraftCommentView[];
    }) => Effect.Effect<
      ReviewPlan & {
        comparison: PullRequestComparison;
        deciding: ReviewDeciding;
      },
      GitHubReadError | ReviewChangedError
    >;
  }
>()('@porcelain/reviews/PreviewPullRequestReviewService') {
  static readonly layer = Layer.effect(
    PreviewPullRequestReviewService,
    Effect.gen(function* () {
      const reviewer = yield* PullRequestReviewer;
      return {
        execute: Effect.fn('PreviewPullRequestReviewService.execute')(
          function* (input) {
            const diff = yield* reviewer.diff(input.target);
            return {
              comparison: diff.comparison,
              deciding: reviewDeciding({
                author: diff.author,
                account: input.target.account,
                headOid: diff.comparison.headOid,
                readOid: input.readOid,
              }),
              ...planPullRequestReview(input.comments, diff),
            };
          },
        ),
      };
    }),
  );
}
