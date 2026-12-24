import { EventPublisher } from '../../ports/event-publisher.ts';
import { RecordWalkthroughPullRequestsService } from '@porcelain/walkthroughs/services';
import { Lanes } from '../../runtime/lanes.ts';
import { LaneKeys } from '../../runtime/lane-keys.ts';
import { recentPullRequestCutoff } from '@porcelain/reviews/rules';
import { registeredProjectReport } from '@porcelain/projects/rules';
import { Context, Effect, Layer, Clock } from 'effect';
import type {
  ProjectParams,
  ListPullRequestsResponse,
} from '@porcelain/contracts/projects';
import type { ProjectNotFoundError } from '@porcelain/projects/errors';
import { ListGitHubPullRequestsService } from '@porcelain/reviews/services';
import {
  CheckProjectService,
  ListKnownWorktreesService,
} from '@porcelain/projects/services';
import { mapPullRequestSummary } from '@porcelain/reviews/rules';
import { ResolveProjectGitHubUseCasePort } from '../../ports/resolve-project-github-use-case-port.ts';

export class ListProjectPullRequestsUseCase extends Context.Service<
  ListProjectPullRequestsUseCase,
  {
    readonly execute: (
      input: ProjectParams,
    ) => Effect.Effect<ListPullRequestsResponse, ProjectNotFoundError>;
  }
>()('@porcelain/server/ListProjectPullRequestsUseCase') {
  static readonly layer = Layer.effect(
    ListProjectPullRequestsUseCase,
    Effect.gen(function* () {
      const events = yield* EventPublisher;
      const walkthroughs = yield* RecordWalkthroughPullRequestsService;
      const projects = yield* CheckProjectService;
      const worktrees = yield* ListKnownWorktreesService;
      const resolve = yield* ResolveProjectGitHubUseCasePort;
      const github = yield* ListGitHubPullRequestsService;
      const lanes = yield* Lanes;
      const keys = yield* LaneKeys;
      return {
        execute: Effect.fn('ListProjectPullRequestsUseCase.execute')(
          function* (input) {
            const { repository, selection } = yield* resolve.execute(input);
            if (selection.unavailable !== undefined)
              return selection.unavailable;
            if (repository === undefined || selection.choice === undefined)
              return { kind: 'unavailable', reason: 'not-github' };
            const project = yield* lanes.run(keys.inventory(), 'read', () =>
              projects.execute(input),
            );
            const known = yield* worktrees.execute({ projects: [project] });
            const checkouts = registeredProjectReport(
              project,
              known.listings,
            ).worktrees;
            const main = checkouts.find((worktree) => worktree.main);
            const result = yield* github
              .execute({
                ...repository,
                account: selection.choice.account,
                branches: checkouts.flatMap(({ branch }) => branch ?? []),
              })
              .pipe(Effect.result);
            if (result._tag === 'Failure')
              return { kind: 'unavailable', reason: result.failure.reason };
            const recentlyClosedSince = recentPullRequestCutoff(
              yield* Clock.currentTimeMillis,
            );
            const pullRequests = [
              ...result.success.open,
              ...result.success.recent.filter(
                (pr) => pr.updatedAt >= recentlyClosedSince,
              ),
            ].map(mapPullRequestSummary);
            const defaultCheckout =
              main === undefined
                ? undefined
                : { worktreeId: main.id, branch: main.branch };
            const recorded = yield* lanes.run(
              keys.walkthroughs(),
              'write',
              () =>
                walkthroughs.execute({
                  projectId: input.projectId,
                  defaultCheckout,
                  everyOpen: result.success.everyOpen,
                  pulls: pullRequests.map((pull) => ({
                    number: pull.number,
                    branch: pull.headBranch,
                    title: pull.title,
                    open: pull.state === 'open',
                  })),
                }),
            );
            if (recorded.titlesChanged || recorded.walkthroughsDeleted)
              yield* events.inventoryChanged();
            if (recorded.walkthroughsDeleted && defaultCheckout !== undefined)
              yield* events.worktreeChanged({
                worktreeId: defaultCheckout.worktreeId,
                change: 'walkthrough',
              });
            return {
              kind: 'available',
              account: selection.choice.account,
              pullRequests,
              openCount: result.success.openCount,
              truncated: result.success.truncated,
              recentlyClosedSince,
            };
          },
        ),
      };
    }),
  );
}
