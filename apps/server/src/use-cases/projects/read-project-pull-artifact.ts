import { Context, Effect, Layer } from 'effect';
import type {
  ProjectPullArtifactParams,
  ReadPullArtifactResponse,
} from '@porcelain/contracts/projects';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import { ReadGitHubArtifactService } from '@porcelain/reviews/services';
import { ReadProjectGitHubTargetUseCasePort } from '../../ports/read-project-github-target-use-case-port.ts';
import { readFromGitHub } from '../../runtime/read-from-github.ts';

export class ReadProjectPullArtifactUseCase extends Context.Service<
  ReadProjectPullArtifactUseCase,
  {
    readonly execute: (
      input: ProjectPullArtifactParams,
    ) => Effect.Effect<ReadPullArtifactResponse, ProjectNotFoundError>;
  }
>()('@porcelain/server/ReadProjectPullArtifactUseCase') {
  static readonly layer = Layer.effect(
    ReadProjectPullArtifactUseCase,
    Effect.gen(function* () {
      const targets = yield* ReadProjectGitHubTargetUseCasePort;
      const artifacts = yield* ReadGitHubArtifactService;
      return {
        execute: Effect.fn('ReadProjectPullArtifactUseCase.execute')((input) =>
          readFromGitHub(targets, input, (pull) =>
            artifacts.execute({ ...pull, artifact: input.artifact }),
          ),
        ),
      };
    }),
  );
}
