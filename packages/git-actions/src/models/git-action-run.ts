import { type Effect, Schema } from 'effect';
import {
  gitActionExpectationSchema,
  type GitActionExpectation,
} from './git-action-expectation.ts';
import {
  gitActionIntentSchema,
  type GitActionIntent,
} from './git-action-intent.ts';
import type {
  GitActionOutcome,
  GitActionReason,
} from './git-action-outcome.ts';
import type { FileChange } from '@porcelain/kernel/models';
import type { GitActionReceiptView } from './git-action-receipt.ts';

const gitActionTargetSchema = Schema.Union([
  Schema.Struct({ kind: Schema.mutableKey(Schema.Literal('unchecked')) }),
  Schema.Struct({
    kind: Schema.mutableKey(Schema.Literal('checked')),
    paths: Schema.mutableKey(
      Schema.Union([
        Schema.mutable(Schema.Array(Schema.String)),
        Schema.Undefined,
      ]),
    ),
  }),
]);
export type GitActionTarget = typeof gitActionTargetSchema.Type;

const gitActionRunSchema = Schema.Struct({
  requestId: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.String),
  worktreeId: Schema.mutableKey(Schema.String),
  intent: Schema.mutableKey(gitActionIntentSchema),
  expected: Schema.mutableKey(gitActionExpectationSchema),
  target: Schema.mutableKey(gitActionTargetSchema),
});
export type GitActionRun = typeof gitActionRunSchema.Type;

type GitActionProgressListener = (line: string) => Effect.Effect<void>;

export type GitActionRunRequest = {
  run: GitActionRun;
  onProgress?: GitActionProgressListener | undefined;
};

export type GitActionRunnerOutcome =
  | { kind: 'finished'; outcome: GitActionOutcome }
  | { kind: 'refused'; reason: GitActionReason; detail: string | undefined }
  | { kind: 'timed-out' };

const beginGitActionInputSchema = Schema.Struct({
  requestId: Schema.String,
  acceptedAt: Schema.String,
});
const beginGitActionResultSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('ready'), run: gitActionRunSchema }),
  Schema.Struct({ kind: Schema.Literal('unavailable') }),
]);
export type BeginGitActionInput = typeof beginGitActionInputSchema.Type;
export type BeginGitActionResult = typeof beginGitActionResultSchema.Type;

export type RunGitActionInput = {
  run: GitActionRun;
  changes: FileChange[];
  omittedChanges: number;
  onProgress?: GitActionProgressListener | undefined;
};

export type RunGitActionResult = {
  outcome: GitActionOutcome;
  reviewStale: boolean;
};

type GitActionScope = { projectId: string; worktreeId: string };

export type AcceptGitActionInput = GitActionScope & {
  requestId: string;
  intent: GitActionIntent;
  expected: GitActionExpectation;
};

export type AcceptGitActionResult =
  | { kind: 'accepted'; receipt: GitActionReceiptView; run: GitActionRun }
  | { kind: 'repeated'; receipt: GitActionReceiptView };
