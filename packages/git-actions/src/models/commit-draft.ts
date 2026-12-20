import type { FingerprintedFile } from './git-action-expectation.ts';
import type { CommitDraftObservation } from './commit-draft-evidence.ts';

export type CommitModel = { id: string; label: string };

export type CommitGroup = { message: string; paths: string[] };

export type CommitDraftMode = 'message' | 'groups';

type CommitDraft = {
  groups: CommitGroup[];
  expectedFiles: FingerprintedFile[];
};

export type CommitDraftCapture = {
  paths: string[];
  bundles: string[][];
  evidence: string;
  expectedFiles: FingerprintedFile[];
};

export type CommitDraftRequest = {
  mode: CommitDraftMode;
  model: string;
  paths: string[];
  evidence: string;
};

export type CommitDraftGeneration =
  | { kind: 'drafted'; groups: CommitGroup[] }
  | { kind: 'unsupported-model' }
  | { kind: 'tool-missing' }
  | { kind: 'tool-failed' }
  | { kind: 'failed' };

export type CommitGroupLimits = { maxGroups: number; maxMessageBytes: number };

export type CaptureCommitDraftInput = {
  worktreeId: string;
  observation: CommitDraftObservation;
  paths: readonly string[];
};

export type CaptureCommitDraftResult = CommitDraftCapture;

export type CaptureCommitDraftOptions = {
  maxComparisons: number;
  maxEvidenceBytes: number;
  maxUntrackedBytes: number;
};

export type GenerateCommitDraftInput = {
  capture: CommitDraftCapture;
  mode: CommitDraftMode;
  model: string;
  profileModels?: readonly { id: string }[] | undefined;
};

export type GenerateCommitDraftResult = CommitDraft;

export type GenerateCommitDraftOptions = CommitGroupLimits;

export type ListCommitModelsResult = CommitModel[];
