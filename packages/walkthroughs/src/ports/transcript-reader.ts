import type { WriterProfile, WalkthroughRun } from '../models/walkthrough.ts';
import type { ConversationMessage } from '../models/coding-conversation.ts';
import { Context, type Effect } from 'effect';
import type { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
export type TranscriptTarget = {
  readonly worktreePath: string;
  readonly branch: string | undefined;
  readonly pullRequest:
    | (NonNullable<WalkthroughRun['pullRequestRepository']> & {
        readonly number: number;
      })
    | undefined;
};
export interface TranscriptReader {
  readonly read: (
    target: TranscriptTarget,
    profile?: Pick<WriterProfile, 'home' | 'provider'>,
  ) => Effect.Effect<readonly ConversationMessage[], WalkthroughFailedError>;
}
export const TranscriptReader = Context.Service<
  '@porcelain/walkthroughs/TranscriptReader',
  TranscriptReader
>('@porcelain/walkthroughs/TranscriptReader');
