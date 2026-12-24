import type { GitHubReadError } from '../errors/github-read-error.ts';
import type { GitHubPullRequestNotFoundError } from '../errors/github-pull-request-not-found-error.ts';
import { Context, type Effect } from 'effect';
import type {
  GitHubPullRequest,
  GitHubPullChecks,
  GitHubPullSummary,
  GitHubRepository,
} from '../models/pull-request.ts';
export type GitHubPullList = {
  readonly open: readonly GitHubPullSummary[];
  readonly openCount: number;
  readonly everyOpen: boolean;
  readonly recent: readonly GitHubPullSummary[];
  readonly truncated: boolean;
};
export type GitHubFreshness = { readonly fresh?: true };
export interface GitHubReader {
  accounts(
    freshness?: GitHubFreshness,
  ): Effect.Effect<readonly string[], GitHubReadError>;
  canRead(
    input: GitHubRepository & { account: string } & GitHubFreshness,
  ): Effect.Effect<boolean, GitHubReadError>;
  read(
    input: GitHubRepository & { account: string; number: number },
  ): Effect.Effect<
    GitHubPullRequest,
    GitHubReadError | GitHubPullRequestNotFoundError
  >;
  checks(
    input: GitHubRepository & { account: string; number: number },
  ): Effect.Effect<
    GitHubPullChecks,
    GitHubReadError | GitHubPullRequestNotFoundError
  >;
  list(
    input: GitHubRepository & {
      account: string;
      branches: readonly string[];
    },
  ): Effect.Effect<GitHubPullList, GitHubReadError>;
}
export const GitHubReader = Context.Service<
  '@porcelain/reviews/GitHubReader',
  GitHubReader
>('@porcelain/reviews/GitHubReader');
