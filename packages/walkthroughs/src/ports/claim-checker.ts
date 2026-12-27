import { Context, type Effect } from 'effect';
import type { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
import type { ClaimVerdict, ReviewClaim } from '../models/overview.ts';
import type { WalkthroughWriterChoice } from '../models/walkthrough.ts';

export interface ClaimChecker {
  readonly check: (input: {
    readonly writer: WalkthroughWriterChoice;
    readonly worktreePath: string;
    readonly mergeBaseOid: string;
    readonly headOid: string;
    readonly claims: readonly ReviewClaim[];
  }) => Effect.Effect<readonly ClaimVerdict[], WalkthroughFailedError>;
}
export const ClaimChecker = Context.Service<
  '@porcelain/walkthroughs/ClaimChecker',
  ClaimChecker
>('@porcelain/walkthroughs/ClaimChecker');
