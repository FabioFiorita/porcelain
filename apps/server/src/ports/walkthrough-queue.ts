import { Context, type Effect } from 'effect';
export type QueuedWalkthrough = { id: string; worktreeId: string };
export interface WalkthroughQueue {
  readonly execute: (run: QueuedWalkthrough) => Effect.Effect<void>;
}
export const WalkthroughQueue = Context.Service<
  '@porcelain/server/WalkthroughQueue',
  WalkthroughQueue
>('@porcelain/server/WalkthroughQueue');
