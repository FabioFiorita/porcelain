import { matchesGitHubPullRequest } from '../rules/github-account.ts';
import { Context, Effect, Layer } from 'effect';
import type {
  GitHubRepository,
  PullRequestMergeMethod,
} from '../models/pull-request.ts';
import { PullRequestMergeRefusedError } from '../errors/pull-request-merge-refused-error.ts';
import { GitHubPullRequestMerger } from '../ports/github-pull-request-merger.ts';

type MergeTarget =
  | {
      readonly kind: 'available';
      readonly repository: GitHubRepository;
      readonly account: string;
      readonly number: number;
    }
  | {
      readonly kind: 'unavailable';
      readonly reason: PullRequestMergeRefusedError['reason'];
    };

export class MergeGitHubPullRequestService extends Context.Service<
  MergeGitHubPullRequestService,
  {
    readonly execute: (
      input:
        | { kind: 'legacy' }
        | {
            kind: 'confirmed';
            target: MergeTarget;
            method: PullRequestMergeMethod;
            displayed: GitHubRepository & { readonly number: number };
            headSha: string;
          },
    ) => Effect.Effect<void, PullRequestMergeRefusedError>;
  }
>()('@porcelain/reviews/MergeGitHubPullRequestService') {
  static readonly layer = Layer.effect(
    MergeGitHubPullRequestService,
    Effect.gen(function* () {
      const github = yield* GitHubPullRequestMerger;
      return {
        execute: Effect.fn('MergeGitHubPullRequestService.execute')(
          function* (input) {
            if (input.kind === 'legacy')
              return yield* new PullRequestMergeRefusedError({
                reason: 'confirmation-required',
              });
            const { target, method, headSha, displayed } = input;
            if (target.kind === 'unavailable')
              return yield* new PullRequestMergeRefusedError({
                reason: target.reason,
              });
            if (
              !matchesGitHubPullRequest(
                { ...target.repository, number: target.number },
                displayed,
              )
            )
              return yield* new PullRequestMergeRefusedError({
                reason: 'repository-changed',
              });
            yield* github.merge({
              ...target.repository,
              account: target.account,
              number: target.number,
              method,
              headSha,
            });
          },
        ),
      };
    }),
  );
}
