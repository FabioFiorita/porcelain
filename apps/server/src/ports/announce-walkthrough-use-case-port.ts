import { Context, type Effect } from 'effect';
import type { WalkthroughActivity } from '@porcelain/walkthroughs/models';
export interface AnnounceWalkthroughUseCasePort {
  readonly execute: (input: {
    worktreeId: string;
    change?: 'walkthrough-conversations';
    activity?: WalkthroughActivity;
  }) => Effect.Effect<void>;
}
export const AnnounceWalkthroughUseCasePort = Context.Service<
  '@porcelain/server/AnnounceWalkthroughUseCasePort',
  AnnounceWalkthroughUseCasePort
>('@porcelain/server/AnnounceWalkthroughUseCasePort');
