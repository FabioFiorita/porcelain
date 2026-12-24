import type { WalkthroughFailedError } from '../errors/walkthrough-failed-error.ts';
import { Context, type Effect } from 'effect';
import type {
  WriterProfile,
  ChangeWriterProfile,
  EvidenceAsset,
  WalkthroughFailure,
  WalkthroughJob,
  WalkthroughSettings,
  WalkthroughWriterChoice,
  WalkthroughRun,
} from '../models/walkthrough.ts';
import type {
  AnswerState,
  StoredWalkthroughMessage,
} from '../models/conversation.ts';
import type { CallDecision, CallTarget } from '../models/decision.ts';
export interface WalkthroughStore {
  readonly readProfiles: () => Effect.Effect<readonly WriterProfile[]>;
  changeProfile(change: ChangeWriterProfile): Effect.Effect<boolean>;
  readDefaultWriter(): Effect.Effect<WalkthroughWriterChoice | undefined>;
  saveDefaultWriter(writer: WalkthroughWriterChoice): Effect.Effect<void>;
  readSettings(projectId: string): Effect.Effect<WalkthroughSettings>;
  saveSettings(
    projectId: string,
    settings: WalkthroughSettings,
  ): Effect.Effect<void>;
  cachePullRequests(
    projectId: string,
    pulls: readonly { branch: string; title: string }[],
  ): Effect.Effect<boolean>;
  readTitles(
    projectId: string,
  ): Effect.Effect<readonly { branch: string; title: string }[]>;
  deleteClosedPullRequestRuns(
    worktreeId: string,
    isClosed: (pullRequest: number) => boolean,
  ): Effect.Effect<boolean>;
  accept(
    job: WalkthroughJob,
    automaticKey?: string,
  ): Effect.Effect<WalkthroughRun, WalkthroughFailedError>;
  read(
    worktreeId: string,
    current?: { branch: string | undefined },
  ): Effect.Effect<WalkthroughRun | undefined>;
  findOlderVersion(
    worktreeId: string,
    current: { branch: string | undefined },
  ): Effect.Effect<boolean>;
  listPending(): Effect.Effect<readonly WalkthroughJob[]>;
  claim(id: string): Effect.Effect<boolean>;
  save(run: WalkthroughRun): Effect.Effect<void>;
  saveAssets(id: string, assets: readonly EvidenceAsset[]): Effect.Effect<void>;
  readAsset(
    id: string,
    assetId: string,
    worktreeId: string,
  ): Effect.Effect<EvidenceAsset | undefined>;
  readJob(runId: string): Effect.Effect<WalkthroughJob | undefined>;
  listReadyRuns(worktreeId: string): Effect.Effect<readonly WalkthroughRun[]>;
  addMessage(message: StoredWalkthroughMessage): Effect.Effect<void>;
  readMessage(
    worktreeId: string,
    messageId: string,
  ): Effect.Effect<StoredWalkthroughMessage | undefined>;
  listMessages(
    worktreeId: string,
  ): Effect.Effect<readonly StoredWalkthroughMessage[]>;
  readOldestAnswering(): Effect.Effect<StoredWalkthroughMessage | undefined>;
  settleAnswer(
    messageId: string,
    answer: Exclude<AnswerState, { status: 'answering' }>,
  ): Effect.Effect<void>;
  failAnswering(failure: WalkthroughFailure): Effect.Effect<readonly string[]>;
  requeueAnswer(worktreeId: string, messageId: string): Effect.Effect<boolean>;
  markOpened(worktreeId: string, runId: string): Effect.Effect<boolean>;
  listDecisions(
    worktreeId: string,
    runId: string,
  ): Effect.Effect<readonly CallDecision[]>;
  saveDecision(
    target: CallTarget,
    decision: Omit<CallDecision, 'step'> | undefined,
  ): Effect.Effect<void>;
}
export const WalkthroughStore = Context.Service<
  '@porcelain/walkthroughs/WalkthroughStore',
  WalkthroughStore
>('@porcelain/walkthroughs/WalkthroughStore');
