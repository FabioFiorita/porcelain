import { Context, Effect, Layer } from 'effect';
import type {
  GitHubRepository,
  PullRequestArtifact,
} from '../models/pull-request.ts';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import { GitHubArtifactReader } from '../ports/github-artifact-reader.ts';
export class ListGitHubArtifactsService extends Context.Service<
  ListGitHubArtifactsService,
  {
    readonly execute: (
      input: GitHubRepository & { account: string; number: number },
    ) => Effect.Effect<readonly PullRequestArtifact[], GitHubReadError>;
  }
>()('@porcelain/reviews/ListGitHubArtifactsService') {
  static readonly layer = Layer.effect(
    ListGitHubArtifactsService,
    Effect.gen(function* () {
      const github = yield* GitHubArtifactReader;
      return {
        execute: Effect.fn('ListGitHubArtifactsService.execute')((input) =>
          github
            .list(input)
            .pipe(
              Effect.catch((error) =>
                error.reason === 'no-access'
                  ? Effect.succeed([])
                  : Effect.fail(error),
              ),
            ),
        ),
      };
    }),
  );
}
