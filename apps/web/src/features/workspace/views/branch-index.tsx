import { TruncatedText } from '@/shared/views/truncated-text';
import { BranchState } from './branch-state';
import type { AsyncResult } from 'effect/reactivity';
import { FileCodeIcon, GitBranchIcon, GitMergeIcon } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { refLabel } from '@porcelain/client/history/rules';
import type { useBranchChanges } from '@/features/changes/index';
import { notify } from '@/shared/views/notify';
import { useToggleReviewed } from '../commands/reviewed';
import { useMergeReview } from '../queries/merge-review';
import { useReviewedMarks } from '../queries/reviewed';
import { BranchFilter } from './branch-filter';
import { OrganizeDiffRow } from './organize-diff-row';
import { useDiffFocus } from '../store';
import { counted } from '@porcelain/client/changes/rules';
import {
  BRANCH,
  BRANCH_CODE,
  MERGE_REVIEW,
  entryKey,
  openCommentLines,
  type OpenDocument,
} from '../rules/documents';
import {
  matchesFilter,
  mergeBranchChanges,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import { branchReviewRange } from '@porcelain/client/changes/rules';
import { branchChangeStatus } from '@porcelain/client/files/rules';
import {
  ReviewedCount,
  SidebarDocumentRow,
  SidebarGroup,
} from './sidebar-section';
import { PendingFileRows, PendingShape } from '@/shared/views/pending-shapes';
import { ChangeRow } from './change-row';
import { useFileComments } from '@/features/comments/index';
import {
  branchChangedFile,
  groupChangedFiles,
  sameNameFolders,
} from '@porcelain/client/changes/rules';
import { SupportingSections } from './supporting-files';
import { useSupportingFilesApart } from '@/features/preferences/index';
import { type ConnectionContext } from '@/shared/workspace/connection';
import { useState } from 'react';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';

const FILTER_FROM_FILES = 20;

export function BranchIndex({
  scope,
  context,
  base,
  activeEntry,
  onOpen,
  sideLabel,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  base: string | undefined;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  sideLabel: string;
}) {
  return (
    <BranchState
      scope={scope}
      context={context}
      base={base}
      pending={
        <PendingShape label="Comparing the branch" className="px-2.5 pt-2">
          <PendingFileRows count={14} />
        </PendingShape>
      }
    >
      {(branch) => (
        <BranchFileList
          scope={scope}
          context={context}
          base={base}
          branch={branch}
          activeEntry={activeEntry}
          onOpen={onOpen}
          sideLabel={sideLabel}
        />
      )}
    </BranchState>
  );
}

function BranchFileList({
  scope,
  context,
  base,
  branch,
  activeEntry,
  onOpen,
  sideLabel,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  base: string | undefined;
  branch: AsyncResult.AsyncResult.Success<
    ReturnType<typeof useBranchChanges>['result']
  >;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  sideLabel: string;
}) {
  const apart = useSupportingFilesApart(context.connection);
  const [supporting, setSupporting] = useState(false);
  const range = branchReviewRange(branch);
  const [filter, setFilter] = useState('');
  const mergeReview = useMergeReview(scope, context);
  const marks = useReviewedMarks(scope, context, range);
  const comments = useFileComments({
    scope,
    context,
    base,
    jump: openCommentLines(onOpen),
  });
  const current = useDiffFocus(scope.worktreeId, activeEntry);
  const reviewed = useToggleReviewed(
    scope,
    context,
    (notice) => notify(notice),
    range,
  );
  if (branch.base === null || branch.base === undefined) return null;
  const items = mergeBranchChanges(branch.files, marks);
  const matching = items.filter(({ path }) => matchesFilter(path, filter));
  const { code, sections } = groupChangedFiles(
    matching,
    apart,
    branchChangedFile,
  );
  const folders = sameNameFolders(items.map((item) => item.path));
  const head =
    branch.head.branch === null || branch.head.branch === undefined
      ? 'this commit'
      : refLabel(branch.head.branch);
  const commits = counted(branch.commits, 'commit');
  const allLabel = 'All branch changes';
  const row = (item: BranchChangeItem) => (
    <ChangeRow
      key={item.path}
      path={item.path}
      document={{ kind: 'branch-file', path: item.path }}
      folder={folders.get(item.path)}
      oldPath={item.status === 'renamed' ? item.oldPath : undefined}
      changeStatus={branchChangeStatus(item)}
      scopes={[item.status]}
      reviewStatus={item.reviewStatus}
      active={
        activeEntry === entryKey({ kind: 'branch-file', path: item.path })
      }
      current={current === item.path}
      onOpen={onOpen}
      sideLabel={sideLabel}
      writeBlock={reviewed.writeBlock}
      commentCount={comments.counts.get(item.path)}
      onComment={(composing) => comments.comment(item.path, composing)}
      canReview={item.fingerprint !== null && item.fingerprint !== undefined}
      onReview={() =>
        reviewed.toggle({
          path: item.path,
          reviewed: item.reviewStatus === 'reviewed',
          fingerprint: item.fingerprint,
        })
      }
    />
  );
  return (
    <>
      {comments.summary}
      {comments.dialogs}
      <ScrollArea className="h-0 min-h-0 flex-1">
        <div className="px-2.5 pt-2 pb-3">
          <ReviewedCount
            reviewed={
              items.filter((item) => item.reviewStatus === 'reviewed').length
            }
            total={items.length}
            label={`${commits} on ${head} since ${refLabel(branch.base.ref)}`}
          />
          {!mergeReview.review && items.length > 1 && (
            <OrganizeDiffRow
              scope={scope}
              context={context}
              base={branch.base.ref}
              items={items}
              activeEntry={activeEntry}
              onOpen={onOpen}
            />
          )}
          {mergeReview.review && (
            <SidebarDocumentRow
              label="Merge review"
              active={activeEntry?.startsWith('merge-review') === true}
              onOpen={() => onOpen(MERGE_REVIEW)}
            >
              <GitMergeIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <TruncatedText className="min-w-0 flex-1" text="Merge review" />
              <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
                {`${items.filter(({ reviewStatus }) => reviewStatus !== 'reviewed').length} left`}
              </span>
            </SidebarDocumentRow>
          )}
          <SidebarDocumentRow
            label={allLabel}
            active={activeEntry === entryKey(BRANCH)}
            onOpen={() => onOpen(BRANCH)}
          >
            <GitBranchIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <TruncatedText className="min-w-0 flex-1" text={allLabel} />
            <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
              {items.length}
            </span>
          </SidebarDocumentRow>
          {sections.length > 0 && (
            <SidebarDocumentRow
              label="Branch code changes"
              active={activeEntry === entryKey(BRANCH_CODE)}
              onOpen={() => onOpen(BRANCH_CODE)}
            >
              <FileCodeIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <TruncatedText
                className="min-w-0 flex-1"
                text="Branch code changes"
              />
              <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
                {code.length}
              </span>
            </SidebarDocumentRow>
          )}
          {items.length === 0 && (
            <p className="px-2 py-1 text-caption text-muted-foreground">
              No changes since {refLabel(branch.base.ref)}
            </p>
          )}
          {items.length >= FILTER_FROM_FILES && (
            <BranchFilter
              value={filter}
              onChange={setFilter}
              matches={matching.length}
            />
          )}
          {items.length > 0 && matching.length === 0 && (
            <p className="px-2 py-1 text-caption text-muted-foreground">
              No changed file matches this filter
            </p>
          )}
          {code.map(row)}
          {sections.length > 0 && (
            <SidebarGroup
              name="Supporting files"
              count={matching.length - code.length}
              expanded={supporting}
              onExpanded={setSupporting}
              onAll={setSupporting}
            >
              <SupportingSections sections={sections} row={row} />
            </SidebarGroup>
          )}
        </div>
      </ScrollArea>
    </>
  );
}
