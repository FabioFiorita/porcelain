import type { ChangeComparison } from '@porcelain/kernel/models';

type BranchStatus = {
  name: string | undefined;
  upstream: string | undefined;
  ahead: number;
  behind: number;
};

export type ChangeStatusObservation = {
  statusToken: string;
  headOid: string | undefined;
  inProgress: 'merge' | 'rebase' | undefined;
  mergeHeadOid: string | undefined;
  branch: BranchStatus | undefined;
  changes: ChangeComparison[];
  omittedChanges: number;
};

type Stash = { oid: string; message: string };

type DiscardedChange = {
  oid: string;
  path: string;
  kind: 'hunk' | 'rename';
};

type HeadCommit = { subject: string; body?: string | undefined };

export type BranchDetailsRequest = {
  worktreeId: string;
  branchName: string | undefined;
  headOid: string | undefined;
};

export type BranchDetails = {
  remoteName: string | undefined;
  sourceRef: string | undefined;
  upstreamOid: string | undefined;
  pushTarget:
    | { remoteName: string; destinationRef: string; ahead: number | undefined }
    | undefined;
  stashes: Stash[];
  discarded: DiscardedChange[];
  headCommit: HeadCommit | undefined;
};
