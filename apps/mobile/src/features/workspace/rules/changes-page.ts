import { walkthroughCodeScopes } from '@porcelain/client/walkthroughs/rules';
import type { ReviewComparison } from '../../../shared/rules/review-comparison';
import {
  counted,
  diffSelection,
  shownChangesText,
  type Change,
  type ChangeSelection,
} from '@porcelain/client/changes/rules';
import { commitPath, commitPaths } from '@porcelain/client/history/rules';
import { refLabel } from '@porcelain/client/history/rules';
import type { ReviewSnapshot } from './comparison';
import type { DiffPageFile } from './diff-page';

type ChangeRead =
  | {
      kind: 'diff';
      selection: ChangeSelection;
      fingerprint: string | undefined;
    }
  | { kind: 'branch'; paths: readonly string[] }
  | { kind: 'untracked' }
  | { kind: 'notice'; title: string };

export type ChangeEntry = DiffPageFile & {
  scope: Change['scope'] | undefined;
  read: ChangeRead;
};

export function changeEntries(snapshot: ReviewSnapshot): ChangeEntry[] {
  if (snapshot.kind === 'branch') {
    const base = snapshot.answer.mergeBaseOid;
    return snapshot.answer.files.map((file) => ({
      key: commitPaths(file).join('\0'),
      path: commitPath(file),
      details: [
        file.status === 'renamed'
          ? `renamed from ${file.oldPath ?? ''}`
          : file.status,
      ],
      scope: undefined,
      read: base
        ? { kind: 'branch', paths: commitPaths(file) }
        : { kind: 'notice', title: 'No comparison base' },
    }));
  }
  return snapshot.answer.changes.flatMap((file) =>
    file.comparisons.map((change) => ({
      key: `${file.path}\0${change.scope}`,
      path: file.path,
      details: [
        change.scope === 'unmerged'
          ? `conflict: ${change.conflict}`
          : change.scope,
      ],
      scope: change.scope,
      read: worktreeRead(change, file.fingerprint ?? undefined),
    })),
  );
}

function worktreeRead(
  change: Change,
  fingerprint: string | undefined,
): ChangeRead {
  if (change.scope === 'untracked') return { kind: 'untracked' };
  if (change.scope === 'unmerged') return { kind: 'notice', title: 'Conflict' };
  const selection = diffSelection(change);
  if (!change.supported || !selection)
    return { kind: 'notice', title: 'Unsupported comparison' };
  return { kind: 'diff', selection, fingerprint };
}

export function changesSummary(
  snapshot: ReviewSnapshot,
  files: number,
  { wholeList = true, codeOnly = false } = {},
) {
  const count = counted(files, codeOnly ? 'code change' : 'change');
  if (snapshot.kind === 'worktree')
    return {
      subtitle: 'Uncommitted',
      description:
        (wholeList
          ? shownChangesText(files, snapshot.answer.omittedChanges)
          : undefined) ?? `${count}, not committed`,
    };
  const { base, head, commits } = snapshot.answer;
  if (!base)
    return {
      subtitle: 'Branch · No base',
      description: 'No comparison base is available.',
    };
  return {
    subtitle: `Branch · ${refLabel(base.ref)}`,
    description: `${head.branch ? refLabel(head.branch) : 'Detached HEAD'} compared with ${refLabel(base.ref)} · ${commits} commits · ${count}`,
  };
}

export function reviewScopeSummary({
  base,
  commits,
  files,
  uncommitted,
}: {
  base: string;
  commits: number;
  files: number;
  uncommitted: number;
}) {
  const committed = [
    ...(commits > 0 ? [counted(commits, 'commit')] : []),
    ...(files > 0 ? [counted(files, 'file')] : []),
  ].join(' · ');
  return [
    ...(committed ? [`${committed} since ${base}`] : []),
    ...(uncommitted > 0 ? [`${uncommitted} uncommitted`] : []),
  ].join(' · ');
}

export type ComparedEntry = ChangeEntry & {
  comparison: ReviewComparison;
  diffKey: string;
};

export function walkthroughChangeEntries(
  branch: ReviewSnapshot,
  working: ReviewSnapshot,
  only?: readonly string[],
): ComparedEntry[] {
  const committed = changeEntries(branch);
  const dirty = changeEntries(working);
  const scopes = walkthroughCodeScopes({
    branch: committed,
    worktree: working.kind === 'worktree' ? working.answer.changes : dirty,
    only,
  });
  return [
    ...committed
      .filter((file) => scopes.branch.includes(file.path))
      .map((file) => ({
        ...file,
        diffKey: file.key,
        key: `branch:${file.key}`,
        details: ['Branch', ...file.details],
        comparison: {
          kind: 'branch' as const,
          ...(branch.kind === 'branch' && branch.answer.base
            ? { base: branch.answer.base.ref }
            : {}),
        },
      })),
    ...dirty
      .filter((file) => scopes.worktree.includes(file.path))
      .map((file) => ({
        ...file,
        diffKey: file.key,
        key: `worktree:${file.key}`,
        details: ['Uncommitted', ...file.details],
        comparison: { kind: 'worktree' as const },
      })),
  ];
}
