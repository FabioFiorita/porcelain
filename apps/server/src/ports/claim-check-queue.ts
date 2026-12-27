import { Context, type Effect } from 'effect';
import type { CheckClaimsService } from '@porcelain/walkthroughs/services';

export interface ClaimCheckQueue {
  readonly execute: (
    input: Parameters<
      Context.Service.Shape<typeof CheckClaimsService>['execute']
    >[0],
  ) => Effect.Effect<void>;
  readonly cancel: (at: {
    readonly worktreeId: string;
    readonly branch: string | undefined;
  }) => Effect.Effect<void>;
}
export const ClaimCheckQueue = Context.Service<
  '@porcelain/server/ClaimCheckQueue',
  ClaimCheckQueue
>('@porcelain/server/ClaimCheckQueue');
