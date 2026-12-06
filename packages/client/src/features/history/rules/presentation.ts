import { absoluteTime } from './relative-time.ts';
import type { CommitFile, CommitRef, CommitSummary } from './commit.ts';
import type {
  ListCommitsResponse,
  ReadChangesResponse,
} from '@porcelain/contracts/changes';

export function commitPaths(file: CommitFile): string[] {
  return [
    ...new Set(
      [file.oldPath, file.newPath].filter(
        (path): path is string => path !== undefined && path !== null,
      ),
    ),
  ];
}
export function commitPath(file: CommitFile) {
  return file.newPath ?? file.oldPath ?? 'Unknown path';
}
const SHORT_OID_LENGTH = 7;
export function shortOid(oid: string) {
  return oid.slice(0, SHORT_OID_LENGTH);
}
export function refLabel(ref: string) {
  return ref.replace(/^refs\/(?:heads|remotes|tags)\//u, '');
}
export function shownRefs(refs: readonly CommitRef[]): CommitRef[] {
  return refs.filter((ref) => ref.kind !== 'head');
}
export function isCurrentBranch(ref: CommitRef, headRef: string | undefined) {
  return ref.kind === 'local-branch' && `refs/heads/${ref.name}` === headRef;
}
export function commitEntry(commit: CommitSummary) {
  return {
    id: commit.oid,
    subject: commit.subject,
    author: commit.author.name,
    time: absoluteTime(commit.author.timestamp),
    shortHash: shortOid(commit.oid),
    refs: commit.refs,
    graph: {
      merge: commit.parentOids.length > 1,
      continues: commit.parentOids.length > 0,
    },
  };
}
export function historyHeading(
  snapshot: ListCommitsResponse['snapshot'] | null,
) {
  switch (snapshot?.head.kind) {
    case 'attached':
      return refLabel(snapshot.head.ref);
    case 'unborn':
      return `No commits yet on ${refLabel(snapshot.head.ref)}`;
    case 'detached':
      return 'Detached HEAD';
    default:
      return 'This branch';
  }
}
export type HistoryEnd =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'more' }
  | { readonly kind: 'end'; readonly message: string };

export function historyEnd(
  read: { readonly waiting: boolean; readonly failed: boolean },
  window: {
    readonly nextAfter: unknown;
    readonly boundary: ListCommitsResponse['boundary'] | null;
  },
  start = 'Start of history.',
): HistoryEnd {
  if (read.waiting) return { kind: 'reading' };
  if (read.failed)
    return { kind: 'failed', message: 'Older commits could not be loaded.' };
  if (window.nextAfter !== null && window.nextAfter !== undefined)
    return { kind: 'more' };
  return {
    kind: 'end',
    message:
      window.boundary === 'shallow'
        ? 'Shallow clone: older history is not available.'
        : window.boundary === 'wide'
          ? 'Too many branches meet here to continue past this point.'
          : start,
  };
}

type BranchTracking = {
  name: string;
  counts: string | null;
  upstream: string;
};

export function branchTracking(
  branch: ReadChangesResponse['branch'],
  snapshot: ListCommitsResponse['snapshot'] | null,
): BranchTracking {
  if (branch === null || branch === undefined)
    return {
      name: historyHeading(snapshot),
      counts: null,
      upstream: 'Branch status unavailable',
    };
  if (!branch.name)
    return {
      name: 'Detached HEAD',
      counts: null,
      upstream: 'No branch checked out',
    };
  if (!branch.upstream)
    return {
      name: branch.name,
      counts: null,
      upstream: 'No upstream',
    };
  return {
    name: branch.name,
    counts: `${branch.ahead} ahead · ${branch.behind} behind`,
    upstream: `against ${branch.upstream}`,
  };
}
