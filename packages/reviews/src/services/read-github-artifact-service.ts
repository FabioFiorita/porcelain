import { Context, Effect, Layer } from 'effect';
import type { GitHubRepository } from '../models/pull-request.ts';
import type { GitHubReadError } from '../errors/github-read-error.ts';
import { GitHubArtifactReader } from '../ports/github-artifact-reader.ts';
import { githubDescription } from '../rules/github-description.ts';
export class ReadGitHubArtifactService extends Context.Service<
  ReadGitHubArtifactService,
  {
    readonly execute: (
      input: GitHubRepository & {
        account: string;
        number: number;
        artifact: number;
      },
    ) => Effect.Effect<
      | { readonly kind: 'available'; readonly body: string }
      | {
          readonly kind: 'unavailable';
          readonly reason: 'artifact-missing' | 'artifact-too-large';
        },
      GitHubReadError
    >;
  }
>()('@porcelain/reviews/ReadGitHubArtifactService') {
  static readonly layer = Layer.effect(
    ReadGitHubArtifactService,
    Effect.gen(function* () {
      const github = yield* GitHubArtifactReader;
      return {
        execute: Effect.fn('ReadGitHubArtifactService.execute')(
          function* (input) {
            const artifact = yield* github.read(input);
            return artifact.kind === 'artifact'
              ? {
                  kind: 'available' as const,
                  body: githubDescription(artifact.body, artifact.html),
                }
              : { kind: 'unavailable' as const, reason: artifact.kind };
          },
        ),
      };
    }),
  );
}
