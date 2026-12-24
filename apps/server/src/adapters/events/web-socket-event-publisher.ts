import { LIVE_CHANGED_PATHS } from '@porcelain/contracts/shared';
import type { GitActionReceiptView } from '@porcelain/git-actions/models';
import { Effect, Layer } from 'effect';
import { EventPublisher } from '../../ports/event-publisher.ts';
import { LiveConnections } from '../../runtime/live-updates/live-connections.ts';

export const webSocketEventPublisherLayer = Layer.effect(
  EventPublisher,
  Effect.gen(function* () {
    const connectionsCapability = yield* LiveConnections;
    const gitActionChanged = (input: GitActionReceiptView) =>
      connectionsCapability.toProjectOrWorktree(
        input.projectId,
        input.worktreeId,
        {
          type: 'git-action',
          projectId: input.projectId,
          worktreeId: input.worktreeId,
          receipt: input,
        },
      );
    return {
      inventoryChanged: Effect.fn('EventPublisher.inventoryChanged')(() =>
        connectionsCapability.toEveryone({ type: 'inventory' }),
      ),
      projectChanged: Effect.fn('EventPublisher.projectChanged')((input) =>
        connectionsCapability.toProject(input.projectId, {
          type: 'project',
          projectId: input.projectId,
          change: input.change,
        }),
      ),
      worktreeChanged: Effect.fn('EventPublisher.worktreeChanged')((input) =>
        connectionsCapability.toWorktree(input.worktreeId, (projectId) =>
          input.change === 'walkthrough' ||
          input.change === 'walkthrough-conversations'
            ? {
                type: 'walkthrough',
                change:
                  input.change === 'walkthrough' ? 'run' : 'conversations',
                projectId,
                worktreeId: input.worktreeId,
                ...(input.activity === undefined
                  ? {}
                  : { activity: input.activity }),
              }
            : {
                type: 'worktree',
                projectId,
                worktreeId: input.worktreeId,
                change: input.change,
              },
        ),
      ),
      walkthroughReady: Effect.fn('EventPublisher.walkthroughReady')(
        ({ runId, projectId, worktreeId }) =>
          connectionsCapability.toEveryone({
            type: 'walkthrough-ready',
            runId,
            projectId,
            worktreeId,
          }),
      ),
      filesChanged: Effect.fn('EventPublisher.filesChanged')((input) =>
        connectionsCapability.toWorktree(input.worktreeId, (projectId) => ({
          type: 'worktree',
          projectId,
          worktreeId: input.worktreeId,
          change: 'files',
          ...(input.paths.length > 0 && input.paths.length <= LIVE_CHANGED_PATHS
            ? { paths: input.paths }
            : {}),
        })),
      ),
      gitActionProgressed: Effect.fn('EventPublisher.gitActionProgressed')(
        gitActionChanged,
      ),
      gitActionChanged: Effect.fn('EventPublisher.gitActionChanged')(
        gitActionChanged,
      ),
    };
  }),
);
