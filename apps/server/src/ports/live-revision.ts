import { Context, type Effect } from 'effect';

export interface LiveRevision {
  current(): Effect.Effect<number>;
  advance(): Effect.Effect<void>;
}

export const LiveRevision = Context.Service<
  '@porcelain/server/LiveRevision',
  LiveRevision
>('@porcelain/server/LiveRevision');
