import { Context, type Effect } from 'effect';

export interface OpenWorktrees {
  list(): Effect.Effect<readonly string[]>;
}

export const OpenWorktrees = Context.Service<
  '@porcelain/server/OpenWorktrees',
  OpenWorktrees
>('@porcelain/server/OpenWorktrees');
