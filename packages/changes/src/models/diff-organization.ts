import type { ChangeKind } from '@porcelain/kernel/models';
import type { ChangeDiffContent } from './change-diff.ts';
import type { FileEdit } from './branch-edits.ts';

export type DiffGroup = {
  title: string;
  why: string;
  look: boolean;
  paths: string[];
};

export type OrganizedDiff = {
  headOid: string;
  mergeBaseOid: string | undefined;
  groups: DiffGroup[];
};

export type OrganizableFile = {
  path: string;
  oldPath: string | undefined;
  status: ChangeKind;
  edit: FileEdit;
  content: ChangeDiffContent | undefined;
};

export type OrganizeBranchInput = {
  headOid: string;
  mergeBaseOid: string | undefined;
  files: readonly OrganizableFile[];
  model: string;
  profileModels?: readonly { id: string }[] | undefined;
};

export type ProposedDiffGroup = {
  title: string;
  why: string;
  look: boolean;
  files: readonly number[];
};

export type DiffOrganizerRequest = {
  model: string;
  files: number;
  evidence: string;
};

export type OrganizeBranchOptions = {
  maxFiles: number;
  maxEvidenceBytes: number;
};
