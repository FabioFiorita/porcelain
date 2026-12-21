import { Schema } from 'effect';
import type { GitActionExpectation } from './git-action-expectation.ts';
import {
  type GitActionIntent,
  type GitActionKind,
  gitActionIntentSchema,
} from './git-action-intent.ts';
import type {
  GitActionResult,
  GitActionReason,
  GitActionOutcome,
} from './git-action-outcome.ts';

const gitActionReceiptStateSchema = Schema.Union([
  Schema.Literal('running'),
  Schema.Literal('succeeded'),
  Schema.Literal('no-change'),
  Schema.Literal('rejected'),
  Schema.Literal('conflicted'),
  Schema.Literal('interrupted'),
]);

type GitActionReceiptState = typeof gitActionReceiptStateSchema.Type;

export type GitActionReceipt = {
  requestId: string;
  projectId: string;
  worktreeId: string;
  action: GitActionKind;
  intent: GitActionIntent;
  expected: GitActionExpectation;
  state: GitActionReceiptState;
  reason?: GitActionReason | undefined;
  message?: string | undefined;
  result?: GitActionResult | undefined;
  progress: string[];
  refreshRequired: boolean;
  acceptedAt: string;
  finishedAt?: string | undefined;
};

export type GitActionReceiptKey = { requestId: string };

export type GitActionReceiptView = Pick<
  GitActionReceipt,
  | 'requestId'
  | 'projectId'
  | 'worktreeId'
  | 'action'
  | 'state'
  | 'reason'
  | 'message'
  | 'result'
  | 'progress'
  | 'acceptedAt'
  | 'finishedAt'
>;

export type ReadGitActionReceiptInput = {
  worktreeId: string;
  requestId: string;
};

export type ReadGitActionReceiptResult = GitActionReceiptView;

export type InterruptGitActionInput = { requestId: string };

export type InterruptGitActionResult = GitActionReceiptView;

export type FinishGitActionInput = {
  requestId: string;
  outcome: GitActionOutcome;
};

export type FinishGitActionResult = GitActionReceiptView;

export type RecordGitActionProgressInput = { requestId: string; line: string };

export type RecordGitActionProgressResult =
  | { kind: 'recorded'; receipt: GitActionReceiptView }
  | { kind: 'not-running' };

export type RecordGitActionProgressOptions = { progressLines: number };

const readQueuedGitActionResultSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('ready'),
    receipt: Schema.Struct({
      requestId: Schema.String,
      acceptedAt: Schema.String,
      projectId: Schema.String,
      worktreeId: Schema.String,
      intent: gitActionIntentSchema,
      state: gitActionReceiptStateSchema,
    }),
  }),
  Schema.Struct({ kind: Schema.Literal('unavailable') }),
]);

export type ReadQueuedGitActionResult =
  typeof readQueuedGitActionResultSchema.Type;
