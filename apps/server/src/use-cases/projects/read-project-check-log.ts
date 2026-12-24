import { Context, Effect, Layer } from 'effect';
import type {
  ProjectPullJobParams,
  ReadCheckLogQuery,
  ReadCheckLogResponse,
} from '@porcelain/contracts/projects';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import { ReadGitHubCheckLogService } from '@porcelain/reviews/services';
import { ReadProjectGitHubTargetUseCasePort } from '../../ports/read-project-github-target-use-case-port.ts';
import { readFromGitHub } from '../../runtime/read-from-github.ts';

export class ReadProjectCheckLogUseCase extends Context.Service<
  ReadProjectCheckLogUseCase,
  {
    readonly execute: (
      input: ProjectPullJobParams & ReadCheckLogQuery,
    ) => Effect.Effect<ReadCheckLogResponse, ProjectNotFoundError>;
  }
>()('@porcelain/server/ReadProjectCheckLogUseCase') {
  static readonly layer = Layer.effect(
    ReadProjectCheckLogUseCase,
    Effect.gen(function* () {
      const targets = yield* ReadProjectGitHubTargetUseCasePort;
      const logs = yield* ReadGitHubCheckLogService;
      return {
        execute: Effect.fn('ReadProjectCheckLogUseCase.execute')((input) =>
          readFromGitHub(targets, input, (pull) =>
            logs.execute({
              ...pull,
              jobId: input.jobId,
              from: input.from,
              to: input.to,
            }),
          ),
        ),
      };
    }),
  );
}
