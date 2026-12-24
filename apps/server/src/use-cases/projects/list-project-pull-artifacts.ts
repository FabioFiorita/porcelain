import { Context, Effect, Layer } from 'effect';
import type {
  ProjectPullRequestParams,
  ListPullArtifactsResponse,
} from '@porcelain/contracts/projects';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import { ListGitHubArtifactsService } from '@porcelain/reviews/services';
import { ReadProjectGitHubTargetUseCasePort } from '../../ports/read-project-github-target-use-case-port.ts';
import { readFromGitHub } from '../../runtime/read-from-github.ts';

export class ListProjectPullArtifactsUseCase extends Context.Service<
  ListProjectPullArtifactsUseCase,
  {
    readonly execute: (
      input: ProjectPullRequestParams,
    ) => Effect.Effect<ListPullArtifactsResponse, ProjectNotFoundError>;
  }
>()('@porcelain/server/ListProjectPullArtifactsUseCase') {
  static readonly layer = Layer.effect(
    ListProjectPullArtifactsUseCase,
    Effect.gen(function* () {
      const targets = yield* ReadProjectGitHubTargetUseCasePort;
      const artifacts = yield* ListGitHubArtifactsService;
      return {
        execute: Effect.fn('ListProjectPullArtifactsUseCase.execute')((input) =>
          readFromGitHub(targets, input, (pull) =>
            artifacts.execute(pull).pipe(
              Effect.map((items) => ({
                kind: 'available' as const,
                artifacts: items,
              })),
            ),
          ),
        ),
      };
    }),
  );
}
