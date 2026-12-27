import { Context, type Effect } from 'effect';
import type {
  ClaimCheck,
  OverviewClaims,
  OverviewPart,
  WalkthroughOverview,
} from '../models/overview.ts';
import type { WalkthroughFailure } from '../models/walkthrough.ts';

type BranchOverview = {
  readonly worktreeId: string;
  readonly branch: string | undefined;
};

export interface OverviewStore {
  readonly read: (at: BranchOverview) => Effect.Effect<WalkthroughOverview>;
  readonly readHtml: (input: {
    readonly worktreeId: string;
    readonly pageId: string;
  }) => Effect.Effect<string | undefined>;
  readonly savePage: (
    at: BranchOverview,
    page: NonNullable<WalkthroughOverview['page']>,
    html: string,
  ) => Effect.Effect<void>;
  readonly saveClaims: (
    at: BranchOverview,
    claims: OverviewClaims,
  ) => Effect.Effect<void>;
  readonly saveCheck: (input: {
    readonly worktreeId: string;
    readonly claimsId: string;
    readonly check: ClaimCheck;
  }) => Effect.Effect<boolean>;
  readonly failChecking: (
    failure: WalkthroughFailure,
  ) => Effect.Effect<readonly string[]>;
  readonly remove: (
    at: BranchOverview,
    part: OverviewPart | undefined,
  ) => Effect.Effect<void>;
}
export const OverviewStore = Context.Service<
  '@porcelain/walkthroughs/OverviewStore',
  OverviewStore
>('@porcelain/walkthroughs/OverviewStore');
