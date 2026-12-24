import { Context, Effect, Layer } from 'effect';
import type { GitHubRepository } from '../models/pull-request.ts';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import { GitHubReader, type GitHubPullList } from '../ports/github-reader.ts';
export class ListGitHubPullRequestsService extends Context.Service<
  ListGitHubPullRequestsService,
  {
    readonly execute: (
      input: GitHubRepository & {
        account: string;
        branches: readonly string[];
      },
    ) => Effect.Effect<GitHubPullList, GitHubReadError>;
  }
>()('@porcelain/reviews/ListGitHubPullRequestsService') {
  static readonly layer = Layer.effect(
    ListGitHubPullRequestsService,
    Effect.gen(function* () {
      const github = yield* GitHubReader;
      return {
        execute: Effect.fn('ListGitHubPullRequestsService.execute')((input) =>
          github.list(input),
        ),
      };
    }),
  );
}
