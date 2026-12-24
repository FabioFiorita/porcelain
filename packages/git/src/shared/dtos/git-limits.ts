import type { ProcessGroupLimits } from '@porcelain/process';

export type GitLimits = {
  processGroup: ProcessGroupLimits;
  readTimeoutMs: number;
  outputBytes: number;
  followUpTimeoutMs: number;
  renames: { limit: number; similarityPercent: number };
  inspection: {
    statusBytes: number;
    maxChanges: number;
    maxPathLength: number;
    diffBatchBytes: number;
    patchBytes: number;
    selectedDiffBytes: number;
    upstreamOidBytes: number;
    ignoredPathsBytes: number;
    checkIgnoredBytes: number;
    checkoutDirectoryBytes: number;
    stashListBytes: number;
    maxStashes: number;
    contextLines: number;
    submoduleStatusBytes: number;
    filterConfigBytes: number;
    filterPathsBytes: number;
    filterAttributesBytes: number;
    trackedPathsBytes: number;
    maxTrackedPaths: number;
    textSearchBytes: number;
    maxSearchLines: number;
    maxSearchLinesPerFile: number;
    searchLineLength: number;
    headCommitBytes: number;
    branchTrackingBytes: number;
    discardedRefsBytes: number;
    discardedBlobsBytes: number;
    maxDiscarded: number;
  };
  history: {
    defaultCommits: number;
    maxCommits: number;
    maxFrontier: number;
    maxCommitFiles: number;
    maxBranchBases: number;
    subjectBytes: number;
    bodyBytes: number;
  };
  actions: {
    maxCommitPaths: number;
    maxNewFiles: number;
    remoteCheckTimeoutMs: number;
  };
};
