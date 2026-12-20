import { type Effect, Context } from 'effect';
import type {
  CommitDraftGeneration,
  CommitDraftRequest,
  CommitModel,
  CaptureCommitDraftOptions as CaptureCommitDraftOptionsShape,
  GenerateCommitDraftOptions as GenerateCommitDraftOptionsShape,
} from '../models/commit-draft.ts';
import type { GitIoFailure } from '@porcelain/git/errors';
import type { WorktreeRead } from '@porcelain/effects/worktree';
import type {
  SelectedDiffRequest,
  UntrackedFileRead,
  UntrackedFileRequest,
} from '../models/commit-draft-evidence.ts';

export interface CommitDraftSource {
  generate(
    input: CommitDraftRequest,
  ): Effect.Effect<CommitDraftGeneration, never, never>;
}

export const CommitDraftSource = Context.Service<
  '@porcelain/git-actions/CommitDraftSource',
  CommitDraftSource
>('@porcelain/git-actions/CommitDraftSource');

export interface CommitModelReader {
  list(): Effect.Effect<CommitModel[], never, never>;
}

export const CommitModelReader = Context.Service<
  '@porcelain/git-actions/CommitModelReader',
  CommitModelReader
>('@porcelain/git-actions/CommitModelReader');

export const CaptureCommitDraftOptions = Context.Service<
  '@porcelain/git-actions/CaptureCommitDraftOptions',
  CaptureCommitDraftOptionsShape
>('@porcelain/git-actions/CaptureCommitDraftOptions');

export const GenerateCommitDraftOptions = Context.Service<
  '@porcelain/git-actions/GenerateCommitDraftOptions',
  GenerateCommitDraftOptionsShape
>('@porcelain/git-actions/GenerateCommitDraftOptions');

export interface SelectedDiffReader {
  read(
    input: SelectedDiffRequest,
  ): Effect.Effect<string, GitIoFailure, WorktreeRead>;
}

export const SelectedDiffReader = Context.Service<
  '@porcelain/git-actions/SelectedDiffReader',
  SelectedDiffReader
>('@porcelain/git-actions/SelectedDiffReader');

export interface UntrackedFileReader {
  read(
    input: UntrackedFileRequest,
  ): Effect.Effect<UntrackedFileRead, never, WorktreeRead>;
}

export const UntrackedFileReader = Context.Service<
  '@porcelain/git-actions/UntrackedFileReader',
  UntrackedFileReader
>('@porcelain/git-actions/UntrackedFileReader');
