import { Context, type Effect } from 'effect';
import type { WalkthroughStanding } from '../models/standing.ts';
import type {
  WalkthroughSettings,
  WalkthroughWriterChoice,
} from '../models/walkthrough.ts';
export interface WalkthroughInventoryReader {
  readonly readProject: (input: {
    projectId: string;
    worktrees: readonly { id: string; branch?: string | undefined }[];
  }) => Effect.Effect<{
    settings: WalkthroughSettings;
    titles: readonly { branch: string; title: string }[];
    walkthroughs: ReadonlyMap<
      string,
      { title: string | undefined; standing: WalkthroughStanding }
    >;
  }>;
  readonly readDefaultWriter: () => Effect.Effect<
    WalkthroughWriterChoice | undefined
  >;
}
export const WalkthroughInventoryReader = Context.Service<
  '@porcelain/walkthroughs/WalkthroughInventoryReader',
  WalkthroughInventoryReader
>('@porcelain/walkthroughs/WalkthroughInventoryReader');
