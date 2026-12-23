import { Context, type Effect } from 'effect';
import type {
  GitHubRepository,
  PullRequestArtifact,
} from '../models/pull-request.ts';
import type { GitHubReadError } from '../errors/github-read-error.ts';
export interface GitHubArtifactReader {
  list(
    input: GitHubRepository & { account: string; number: number },
  ): Effect.Effect<readonly PullRequestArtifact[], GitHubReadError>;
  read(
    input: GitHubRepository & {
      account: string;
      number: number;
      artifact: number;
    },
  ): Effect.Effect<
    | {
        readonly kind: 'artifact';
        readonly body: string;
        readonly html: string | undefined;
      }
    | { readonly kind: 'artifact-missing' | 'artifact-too-large' },
    GitHubReadError
  >;
}
export const GitHubArtifactReader = Context.Service<
  '@porcelain/reviews/GitHubArtifactReader',
  GitHubArtifactReader
>('@porcelain/reviews/GitHubArtifactReader');
