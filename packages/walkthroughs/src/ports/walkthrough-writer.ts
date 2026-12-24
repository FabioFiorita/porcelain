import { Context, type Effect } from 'effect';
import type { WalkthroughContent, WalkthroughDraft } from '../models/guide.ts';
import type {
  WalkthroughEvidence,
  WalkthroughJob,
  WalkthroughRun,
} from '../models/walkthrough.ts';
import type { ConversationMessage } from '../models/coding-conversation.ts';
import type { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
export interface WalkthroughWriter {
  readonly write: (
    input: WalkthroughJob & {
      readonly evidence: WalkthroughEvidence;
      readonly transcript: readonly ConversationMessage[];
      readonly recordSession: (id: string) => Effect.Effect<void>;
      readonly reportActivity: (message: string) => Effect.Effect<void>;
    },
  ) => Effect.Effect<
    {
      readonly content: WalkthroughDraft;
      readonly sessionId: string;
      readonly durationMs: number;
      readonly costUsd: number | undefined;
    },
    WalkthroughFailedError
  >;
  readonly answer: (input: {
    readonly run: WalkthroughRun;
    readonly content: WalkthroughContent;
    readonly patch: string;
    readonly omittedFiles?: readonly string[] | undefined;
    readonly worktreePath: string;
    readonly stopTitle: string | undefined;
    readonly text: string;
  }) => Effect.Effect<
    {
      readonly text: string;
      readonly sessionId: string;
      readonly durationMs: number;
      readonly costUsd: number | undefined;
    },
    WalkthroughFailedError
  >;
}
export const WalkthroughWriter = Context.Service<
  '@porcelain/walkthroughs/WalkthroughWriter',
  WalkthroughWriter
>('@porcelain/walkthroughs/WalkthroughWriter');
