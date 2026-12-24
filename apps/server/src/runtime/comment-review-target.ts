import { Effect } from 'effect';
import type { ReviewPreviewResponse } from '@porcelain/contracts/comments';
import type { DraftCommentView } from '@porcelain/reviews/models';
import type { PullRequestReviewer } from '@porcelain/reviews/ports';
import type { ResolveProjectGitHubUseCasePort } from '../ports/resolve-project-github-use-case-port.ts';

type Unavailable = Extract<ReviewPreviewResponse, { kind: 'unavailable' }>;

export const commentReviewTarget = Effect.fn('Comments.reviewTarget')(
  function* (
    capabilities: {
      readonly resolve: ResolveProjectGitHubUseCasePort;
      readonly reviewer: PullRequestReviewer;
    },
    input: {
      readonly projectId: string;
      readonly branch: string;
      readonly comments: readonly DraftCommentView[];
    },
  ) {
    const open = input.comments.filter(
      (comment) => comment.publication.status === 'draft',
    );
    const unavailable = (reason: Unavailable['reason']) => ({
      open,
      found: { kind: 'unavailable' as const, reason },
    });
    const { repository, selection } = yield* capabilities.resolve.execute({
      projectId: input.projectId,
    });
    if (selection.unavailable) return unavailable(selection.unavailable.reason);
    if (!repository || !selection.choice) return unavailable('not-github');
    if (!input.branch) return unavailable('no-pull-request');
    const read = yield* capabilities.reviewer
      .openOfBranch({
        ...repository,
        account: selection.choice.account,
        branch: input.branch,
      })
      .pipe(Effect.result);
    if (read._tag === 'Failure') return unavailable(read.failure.reason);
    const pull = read.success;
    if (!pull) return unavailable('no-pull-request');
    return {
      open,
      found: {
        kind: 'available' as const,
        pullRequest: {
          ...repository,
          number: pull.number,
          url: pull.url,
          title: pull.title,
        },
        target: {
          ...repository,
          account: selection.choice.account,
          number: pull.number,
        },
      },
    };
  },
);
