import type { CommentAnchor } from '@porcelain/client/comments/rules';
type LineRange = Pick<
  Extract<CommentAnchor, { kind: 'lines' }>,
  'side' | 'start' | 'end'
>;
import { shortOid } from '@porcelain/client/history/rules';

export type DocumentRef =
  | { kind: 'review' }
  | { kind: 'all-changes' }
  | { kind: 'code' }
  | { kind: 'supporting' }
  | { kind: 'change'; path: string }
  | { kind: 'file'; path: string }
  | { kind: 'commit'; oid: string }
  | {
      kind: 'pull-request';
      projectId: string;
      number: number;
      environmentId?: string;
    }
  | { kind: 'branch' }
  | { kind: 'branch-code' }
  | { kind: 'branch-file'; path: string }
  | { kind: 'organized' }
  | { kind: 'merge-review'; step?: string }
  | { kind: 'graph' }
  | { kind: 'timeline'; path: string };

const REVIEW: DocumentRef = { kind: 'review' };
export const ALL_CHANGES: DocumentRef = { kind: 'all-changes' };
export const CODE_CHANGES: DocumentRef = { kind: 'code' };
export const SUPPORTING_FILES: DocumentRef = { kind: 'supporting' };
export const BRANCH: DocumentRef = { kind: 'branch' };
export const BRANCH_CODE: DocumentRef = { kind: 'branch-code' };
export const ORGANIZED: DocumentRef = { kind: 'organized' };
export const MERGE_REVIEW: DocumentRef = { kind: 'merge-review' };
const GRAPH: DocumentRef = { kind: 'graph' };

export function pullRequestDocument(input: {
  projectId: string;
  number: number;
  environmentId: string;
  shownOn: string;
}): DocumentRef {
  return {
    kind: 'pull-request',
    projectId: input.projectId,
    number: input.number,
    ...(input.environmentId === input.shownOn
      ? {}
      : { environmentId: input.environmentId }),
  };
}

export function openCommentLines(open: OpenDocument) {
  return (
    anchor: Extract<CommentAnchor, { kind: 'lines' }>,
    surface: NonNullable<typeof anchor.surface>,
  ) =>
    open(
      { kind: surface, path: anchor.path },
      { path: anchor.path, lines: anchor },
    );
}

export function entryKey(ref: DocumentRef): string {
  switch (ref.kind) {
    case 'review':
      return 'review';
    case 'all-changes':
      return 'all-changes';
    case 'code':
      return 'code';
    case 'supporting':
      return 'supporting';
    case 'change':
      return `change:${ref.path}`;
    case 'file':
      return `file:${ref.path}`;
    case 'commit':
      return `commit:${ref.oid}`;
    case 'pull-request':
      return `pull-request:${ref.projectId}:${ref.number}${ref.environmentId ? `:environment=${encodeURIComponent(ref.environmentId)}` : ''}`;
    case 'branch':
      return 'branch';
    case 'branch-code':
      return 'branch-code';
    case 'branch-file':
      return `branch:${ref.path}`;
    case 'organized':
      return 'organized';
    case 'merge-review':
      return ref.step === undefined
        ? 'merge-review'
        : `merge-review:${ref.step}`;
    case 'graph':
      return 'graph';
    case 'timeline':
      return `timeline:${ref.path}`;
  }
}

const BRANCH_KINDS: readonly DocumentRef['kind'][] = [
  'review',
  'branch',
  'branch-code',
  'branch-file',
  'organized',
  'merge-review',
];

export function comparesBranch(entry: string | undefined): boolean {
  const ref = parseEntry(entry);
  return ref === null || BRANCH_KINDS.includes(ref.kind);
}

export function parseEntry(entry: string | undefined): DocumentRef | null {
  if (entry === null || entry === undefined || entry === '') return null;
  if (entry === 'review') return REVIEW;
  if (entry === 'all-changes') return ALL_CHANGES;
  if (entry === 'code') return CODE_CHANGES;
  if (entry === 'supporting') return SUPPORTING_FILES;
  if (entry === 'branch') return BRANCH;
  if (entry === 'branch-code') return BRANCH_CODE;
  if (entry === 'organized') return ORGANIZED;
  if (entry === 'merge-review') return MERGE_REVIEW;
  if (entry === 'graph') return GRAPH;

  const separator = entry.indexOf(':');
  if (separator <= 0) return null;
  const kind = entry.slice(0, separator);
  const value = entry.slice(separator + 1);
  if (value === '') return null;

  switch (kind) {
    case 'change':
    case 'file':
    case 'timeline':
      return { kind, path: value };
    case 'branch':
      return { kind: 'branch-file', path: value };
    case 'merge-review': {
      return /^[a-z0-9-]+$/.test(value) ? { kind, step: value } : null;
    }
    case 'commit':
      return /^[0-9a-f]{4,64}$/.test(value) ? { kind, oid: value } : null;
    case 'pull-request': {
      const [projectId, number, environmentId, extra] = value.split(':');
      return projectId !== undefined &&
        projectId.length > 0 &&
        number !== undefined &&
        extra === undefined &&
        (environmentId === undefined ||
          /^environment=[a-zA-Z0-9_-]+$/.test(environmentId)) &&
        /^[1-9][0-9]*$/.test(number) &&
        Number.isSafeInteger(Number(number))
        ? {
            kind,
            projectId,
            number: Number(number),
            ...(environmentId
              ? { environmentId: environmentId.slice('environment='.length) }
              : {}),
          }
        : null;
    }
    default:
      return null;
  }
}

export function documentSubject(ref: DocumentRef | null): string {
  switch (ref?.kind) {
    case undefined:
      return 'This worktree';
    case 'review':
      return 'The Walkthrough';
    case 'file':
      return 'This file';
    case 'commit':
      return 'This commit';
    case 'pull-request':
      return 'This pull request';
    case 'graph':
      return 'The commit graph';
    case 'timeline':
      return 'This file history';
    case 'all-changes':
    case 'code':
    case 'supporting':
    case 'change':
    case 'branch':
    case 'branch-code':
    case 'branch-file':
    case 'organized':
    case 'merge-review':
      return 'These changes';
  }
}

export function canonicalEntry(entry: string | undefined) {
  const ref = parseEntry(entry);
  return ref ? entryKey(ref) : undefined;
}

const inMergeReview = (key: string) => key.startsWith('merge-review');

export function withDocument(
  open: readonly string[],
  key: string,
  after?: string | null,
): string[] {
  if (open.includes(key)) return [...open];
  if (inMergeReview(key)) {
    const shown = open.findIndex(inMergeReview);
    if (shown !== -1) return open.with(shown, key);
  }
  const index =
    after === null || after === undefined ? -1 : open.indexOf(after);
  const next = [...open];
  next.splice(index === -1 ? next.length : index + 1, 0, key);
  return next;
}

export type OpenDocument = (
  ref: DocumentRef,
  options?: {
    lines?: LineRange;
    toSide?: boolean;
    preserveFocus?: boolean;
    path?: string;
    entry?: string;
  },
) => void;

export type DocumentFileTarget = {
  lines?: LineRange | undefined;
  path: string;
  entry?: string | undefined;
  nonce: number;
};

export type DocumentInteraction = {
  fileTarget?: DocumentFileTarget | undefined;
  toolbarTarget?: HTMLElement | null | undefined;
  active: boolean;
  worktreeId: string;
  entry: string;
  hidden?: boolean;
  quiet?: boolean;
};

type Surface = 'changes' | 'files' | 'history';

export const surfaceEntry = (surface: Surface) => `surface:${surface}`;

export const surfaceTitles: Record<Surface, string> = {
  changes: 'Changes',
  files: 'Files',
  history: 'History',
};

function documentTitle(ref: DocumentRef): string {
  switch (ref.kind) {
    case 'review':
      return 'Walkthrough';
    case 'all-changes':
      return 'All changes';
    case 'code':
      return 'Code changes';
    case 'supporting':
      return 'Supporting files';
    case 'branch':
      return 'All branch changes';
    case 'branch-code':
      return 'Branch code changes';
    case 'organized':
      return 'Organized diff';
    case 'merge-review':
      return 'Merge review';
    case 'graph':
      return 'Commit graph';
    case 'commit':
      return shortOid(ref.oid);
    case 'pull-request':
      return `PR #${ref.number}`;
    case 'change':
    case 'file':
    case 'branch-file':
      return ref.path.split('/').at(-1) ?? ref.path;
    case 'timeline':
      return `Timeline of ${ref.path.split('/').at(-1) ?? ref.path}`;
  }
}

export function workspaceTitle(input: {
  entry: string | undefined;
  surface: Surface | undefined;
  project: string | undefined;
  environment?: string | undefined;
  firstDocument?: string | undefined;
}): string {
  const ref = parseEntry(input.entry);
  const first =
    input.firstDocument !== undefined && (!ref || ref.kind === 'review')
      ? input.firstDocument
      : undefined;
  const shown =
    first ??
    (ref ? documentTitle(ref) : surfaceTitles[input.surface ?? 'files']);
  const titled = input.project ? `${shown} — ${input.project}` : shown;
  return input.environment ? `${titled} · ${input.environment}` : titled;
}
