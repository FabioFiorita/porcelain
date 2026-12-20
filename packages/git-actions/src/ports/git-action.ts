import { type Effect, Context } from 'effect';
import type {
  GitActionReceipt,
  GitActionReceiptKey,
  RecordGitActionProgressOptions as RecordGitActionProgressOptionsShape,
} from '../models/git-action-receipt.ts';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { WorktreeRead, WorktreeWrite } from '@porcelain/effects/worktree';
import type {
  GitActionRunnerOutcome,
  GitActionRunRequest,
} from '../models/git-action-run.ts';

export interface GitActionReceiptStore {
  read(input: GitActionReceiptKey): Effect.Effect<GitActionReceipt | undefined>;
  accept(
    input: GitActionReceipt,
  ): Effect.Effect<
    { kind: 'inserted' } | { kind: 'existing'; receipt: GitActionReceipt }
  >;
  save(input: GitActionReceipt): Effect.Effect<void>;
}

export const GitActionReceiptStore = Context.Service<
  '@porcelain/git-actions/GitActionReceiptStore',
  GitActionReceiptStore
>('@porcelain/git-actions/GitActionReceiptStore');

export interface GitActionRunner {
  run(
    input: GitActionRunRequest,
  ): Effect.Effect<
    GitActionRunnerOutcome,
    GitIoFailure,
    WorktreeRead | WorktreeWrite
  >;
}

export const GitActionRunner = Context.Service<
  '@porcelain/git-actions/GitActionRunner',
  GitActionRunner
>('@porcelain/git-actions/GitActionRunner');

export const RecordGitActionProgressOptions = Context.Service<
  '@porcelain/git-actions/RecordGitActionProgressOptions',
  RecordGitActionProgressOptionsShape
>('@porcelain/git-actions/RecordGitActionProgressOptions');
