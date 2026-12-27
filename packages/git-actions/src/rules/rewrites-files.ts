import type { GitActionKind } from '../models/git-action-intent.ts';

const REWRITES_FILES: Record<GitActionKind, boolean> = {
  commit: false,
  amend: false,
  fetch: false,
  push: false,
  switch: true,
  pull: true,
  'stash-create': true,
  'stash-apply': true,
  'stash-pop': true,
  discard: true,
};

export const rewritesFiles = (action: GitActionKind) => REWRITES_FILES[action];
