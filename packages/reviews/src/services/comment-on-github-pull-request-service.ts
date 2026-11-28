import { Context, Effect, Layer } from 'effect';
import { PullRequestActionRefusedError } from '../errors/pull-request-action-refused-error.ts';
import { GitHubPullRequestActions } from '../ports/github-pull-request-actions.ts';
import type { GitHubWriteTarget } from './rerun-github-checks-service.ts';

function failure(reason: PullRequestActionRefusedError['reason']) {
  return new PullRequestActionRefusedError({ reason });
}

type ConfirmedComment = {
  readonly target: GitHubWriteTarget;
  readonly expectedRepository: string;
  readonly body: string;
};

export class CommentOnGitHubPullRequestService extends Context.Service<
  CommentOnGitHubPullRequestService,
  {
    readonly execute: (
      input: ConfirmedComment | undefined,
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
            if (input === undefined)
              return yield* failure('comment-target-required');
            const { target, expectedRepository, body } = input;
            if (target.kind === 'unavailable')
              return yield* failure(target.reason);
            const { owner, repo } = target.repository;
            if (
              `${owner}/${repo}`.toLowerCase() !==
              expectedRepository.toLowerCase()
            )
              return yield* failure('comment-target-changed');
            return yield* actions.comment({
              ...target.repository,
              account: target.account,
              number: target.number,
              body,
            });
          },
        ),
      };
    }),
  );
}
