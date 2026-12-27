import { Clock, Context, DateTime, Effect, Layer } from 'effect';
import type { PullRequestReviewFailedError } from '../errors/pull-request-review-failed-error.ts';
import type { PostedReview, PreparedReview } from '../models/draft-comment.ts';
import { DraftCommentStore } from '../ports/draft-comment-store.ts';
import { PullRequestReviewer } from '../ports/pull-request-reviewer.ts';

export class PublishPullRequestReviewService extends Context.Service<
  PublishPullRequestReviewService,
  {
    readonly execute: (
      input: PreparedReview,
    ) => Effect.Effect<PostedReview, PullRequestReviewFailedError>;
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
          function* ({ worktreeId, target, commitId, verdict, review }) {
            const posted = yield* reviewer.post({
              ...target,
              commitId,
              verdict,
              body: review.body,
              comments: review.comments,
            });
            yield* store.markPublished({
              worktreeId,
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
