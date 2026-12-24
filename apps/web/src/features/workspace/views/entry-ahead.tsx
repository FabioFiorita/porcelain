import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  useBranchChanges,
  useBranchDiffs,
  useReviewOverview,
} from '@/features/changes/index';
import { usePreferences } from '@/features/preferences/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import {
  type BranchFile,
  branchRange,
  branchReviewRange,
  type ChangeList,
  mergeReviewChanges,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import { commitPaths } from '@porcelain/client/history/rules';
import { useChangeCode } from '../queries/change-code';
import { usePrefetchReviewed } from '../queries/reviewed';
import { parseEntry } from '../rules/documents';
import { entryAhead, readyEntryOwner } from '../store';

type Owner = { scope: ReviewScope; context: ConnectionContext };

export function EntryAhead({
  base,
  ...owner
}: Owner & { base: string | undefined }) {
  const entry = useAtomValue(entryAhead);
  const document = parseEntry(entry);
  if (!entry || !document) return null;
  if (document.kind === 'change')
    return (
      <ChangeAhead key={entry} {...owner} entry={entry} path={document.path} />
    );
  if (document.kind === 'branch-file')
    return (
      <BranchFileAhead
        key={entry}
        {...owner}
        entry={entry}
        path={document.path}
        base={base}
      />
    );
  return null;
}

function ChangeAhead({
  path,
  ...props
}: Owner & { entry: string; path: string }) {
  const list = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(props.scope, props.context.connection)),
  );
  return list?.changes.some((change) => change.path === path) ? (
    <ChangeCodeAhead {...props} path={path} list={list} />
  ) : null;
}

function ChangeCodeAhead({
  scope,
  context,
  entry,
  path,
  list,
}: Owner & { entry: string; path: string; list: ChangeList }) {
  usePrefetchReviewed(scope, context);
  const { preferences } = usePreferences();
  const { diffs, untracked } = useChangeCode({
    scope,
    connection: context.connection,
    items: mergeReviewChanges(
      list,
      { worktreeId: scope.worktreeId, marks: [] },
      [path],
    ),
    hideWhitespace: preferences.whitespace === 'hide',
    hidden: false,
  });
  useAtomMount(
    readyEntryOwner(diffs.pending || untracked.pending ? undefined : entry),
  );
  return null;
}

function BranchFileAhead({
  base,
  path,
  ...props
}: Owner & { entry: string; path: string; base: string | undefined }) {
  const branch = Option.getOrUndefined(
    AsyncResult.value(
      useBranchChanges(props.scope, props.context.connection, base).result,
    ),
  );
  const file = branch?.files.find((candidate) => candidate.path === path);
  return branch && file ? (
    <BranchCodeAhead {...props} branch={branch} file={file} />
  ) : null;
}

function BranchCodeAhead({
  scope,
  context,
  entry,
  branch,
  file,
}: Owner & {
  entry: string;
  branch: Parameters<typeof branchRange>[0];
  file: BranchFile;
}) {
  usePrefetchReviewed(scope, context, branchReviewRange(branch));
  const { preferences } = usePreferences();
  const diffs = useBranchDiffs(
    scope,
    context.connection,
    branchRange(branch),
    [commitPaths(file)],
    preferences.whitespace === 'hide',
  );
  useAtomMount(readyEntryOwner(diffs.pending ? undefined : entry));
  return null;
}
