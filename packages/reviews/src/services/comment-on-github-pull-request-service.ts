import { Context, Effect, Layer } from 'effect';
import { PullRequestActionRefusedError } from '../errors/pull-request-action-refused-error.ts';
import { GitHubPullRequestActions } from '../ports/github-pull-request-actions.ts';
import type { GitHubRepository } from '../models/pull-request.ts';
import { matchesGitHubPullRequest } from '../rules/github-account.ts';
import type { GitHubWriteTarget } from './rerun-github-checks-service.ts';

function failure(reason: PullRequestActionRefusedError['reason']) {
  return new PullRequestActionRefusedError({ reason });
}

type ConfirmedComment = {
  readonly kind: 'confirmed';
  readonly target: GitHubWriteTarget;
  readonly displayed: GitHubRepository & { readonly number: number };
  readonly body: string;
};

export class CommentOnGitHubPullRequestService extends Context.Service<
  CommentOnGitHubPullRequestService,
  {
    readonly execute: (
      input: ConfirmedComment | { readonly kind: 'legacy' },
    ) => Effect.Effect<{ url: string }, PullRequestActionRefusedError>;
  }
>()('@porcelain/reviews/CommentOnGitHubPullRequestService') {
  static readonly layer = Layer.effect(
    CommentOnGitHubPullRequestService,
    Effect.gen(function* () {
      const actions = yield* GitHubPullRequestActions;
      return {
        execute: Effect.fn('CommentOnGitHubPullRequestService.execute')(
          function* (input) {
            if (input.kind === 'legacy')
              return yield* failure('comment-target-required');
            const { target, displayed, body } = input;
            if (target.kind === 'unavailable')
              return yield* failure(target.reason);
            const destination = { ...target.repository, number: target.number };
            if (!matchesGitHubPullRequest(destination, displayed))
              return yield* failure('comment-target-changed');
            return yield* actions.comment({
              ...destination,
              account: target.account,
              body,
            });
          },
        ),
      };
    }),
  );
}
