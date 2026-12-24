import { Context, type Effect } from 'effect';

export interface NotifyWalkthroughReadyUseCasePort {
  readonly execute: (input: {
    run: { id: string; projectId: string; worktreeId: string };
  }) => Effect.Effect<void>;
}
export const NotifyWalkthroughReadyUseCasePort = Context.Service<
  '@porcelain/server/NotifyWalkthroughReadyUseCasePort',
  NotifyWalkthroughReadyUseCasePort
>('@porcelain/server/NotifyWalkthroughReadyUseCasePort');
