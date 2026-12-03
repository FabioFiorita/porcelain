import { Context, Effect, Layer } from 'effect';
import type {
  ProjectPullRequestParams,
  OpenPullRequestWorktreeResponse,
} from '@porcelain/contracts/projects';
import {
  CheckProjectService,
  FindWorktreeForPathService,
  ListKnownWorktreesService,
  OpenPullRequestWorktreeService,
} from '@porcelain/projects/services';
import type {
  PullRequestWorktreeRefusedError,
  ProjectNotFoundError,
} from '@porcelain/projects/errors';
import type { WorktreeNotFoundError } from '@porcelain/kernel/errors';
import { ReadProjectPullRequestUseCasePort } from '../../ports/read-project-pull-request-use-case-port.ts';
import { InventoryScan } from '../../ports/inventory-scan.ts';
import { Lanes } from '../../runtime/lanes.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
export class OpenPullRequestWorktreeUseCase extends Context.Service<
  OpenPullRequestWorktreeUseCase,
  {
    readonly execute: (
      input: ProjectPullRequestParams,
    ) => Effect.Effect<
      OpenPullRequestWorktreeResponse,
      | ProjectNotFoundError
      | PullRequestWorktreeRefusedError
      | WorktreeNotFoundError
    >;
  }
>()('@porcelain/server/OpenPullRequestWorktreeUseCase') {
  static readonly layer = Layer.effect(
    OpenPullRequestWorktreeUseCase,
    Effect.gen(function* () {
      const pulls = yield* ReadProjectPullRequestUseCasePort;
      const projects = yield* CheckProjectService;
      const worktrees = yield* ListKnownWorktreesService;
      const find = yield* FindWorktreeForPathService;
      const open = yield* OpenPullRequestWorktreeService;
      const inventory = yield* InventoryScan;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      return {
        execute: Effect.fn('OpenPullRequestWorktreeUseCase.execute')(
          function* (input) {
            const response = yield* pulls.execute(input);
            const pull =
              response.kind === 'available' ? response.pullRequest : undefined;
            const project = yield* lanes.run(keys.inventory(), 'read', () =>
              projects.execute({ projectId: input.projectId }),
            );
            const opened = yield* lanes.run(
              keys.project(project),
              'write',
              () =>
                open.execute({
                  number: input.number,
                  pull,
                  commonDirectory: project.commonDirectory,
                  repositoryIdentity: project.repositoryIdentity,
                }),
            );
            if (opened.created) yield* inventory.execute();
            const known = yield* worktrees.execute({ projects: [project] });
            const worktreeId = yield* find.execute({
              worktrees: known.listings[0]?.worktrees ?? [],
              path: opened.path,
            });
            return { worktreeId, created: opened.created };
          },
        ),
      };
    }),
  );
}
