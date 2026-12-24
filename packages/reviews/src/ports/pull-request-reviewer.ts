import { Context, type Effect } from 'effect';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import type { PullRequestReviewFailedError } from '../errors/pull-request-review-failed-error.ts';
import type { ReviewChangedError } from '../errors/review-changed-error.ts';
import type {
  InlineReviewComment,
  PostedReview,
  PullRequestDiff,
  ReviewDecision,
  ReviewVerdict,
} from '../models/draft-comment.ts';
import type { GitHubRepository } from '../models/pull-request.ts';

type PullRequestTarget = GitHubRepository & {
  readonly account: string;
  readonly number: number;
};

export interface PullRequestReviewer {
  openOfBranch(
    input: GitHubRepository & {
      readonly account: string;
      readonly branch: string;
    },
  ): Effect.Effect<
    | { readonly number: number; readonly title: string; readonly url: string }
    | undefined,
    GitHubReadError
  >;
  diff(
    input: PullRequestTarget,
  ): Effect.Effect<PullRequestDiff, GitHubReadError | ReviewChangedError>;
  decision(
    input: PullRequestTarget,
  ): Effect.Effect<
    { readonly verdict: ReviewDecision; readonly commitId: string } | undefined,
    GitHubReadError
  >;
  post(
    input: PullRequestTarget & {
      readonly commitId: string;
      readonly verdict: ReviewVerdict;
      readonly body: string;
      readonly comments: readonly Omit<InlineReviewComment, 'id'>[];
    },
  ): Effect.Effect<PostedReview, PullRequestReviewFailedError>;
}

export const PullRequestReviewer = Context.Service<
  '@porcelain/reviews/PullRequestReviewer',
  PullRequestReviewer
>('@porcelain/reviews/PullRequestReviewer');
