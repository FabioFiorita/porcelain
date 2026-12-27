import type { GitActionPreview } from './git-action.ts';

export type ActionRemote = {
  name: string;
  url: string;
  trackingRef: string;
  display: string;
  acceptedByGit?: boolean | undefined;
};

export type GitActionSnapshot = {
  preview: GitActionPreview;
  remote?: ActionRemote;
  stashLog: string;
};
