import { TruncatedText } from '@/shared/views/truncated-text';
import { BranchState } from './branch-state';
import type { AsyncResult } from 'effect/reactivity';
import { FileCodeIcon, GitBranchIcon } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { refLabel } from '@porcelain/client/history/rules';
import type { useBranchChanges } from '@/features/changes/index';
import { notify } from '@/shared/views/notify';
import { useToggleReviewed } from '../commands/reviewed';
import { useReviewedMarks } from '../queries/reviewed';
import { useDiffFocus } from '../store';
import { counted } from '@porcelain/client/changes/rules';
import {
  BRANCH,
  BRANCH_CODE,
  entryKey,
  openCommentLines,
  type OpenDocument,
} from '../rules/documents';
import {
  mergeBranchChanges,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import { branchReviewRange } from '@porcelain/client/changes/rules';
import { BranchBasePicker } from './branch-base-picker';
import { branchChangeStatus } from '@porcelain/client/files/rules';
import {
  ReviewedCount,
  SidebarDocumentRow,
  SidebarGroup,
} from './sidebar-section';
import { ChangeRow, type ChangeRowExtra } from './change-row';
import { useFileComments } from '@/features/comments/index';
import {
  branchChangedFile,
  groupChangedFiles,
} from '@porcelain/client/changes/rules';
import { SupportingSections } from './supporting-files';
import { useSupportingFilesApart } from '@/features/preferences/index';
import { type ConnectionContext } from '@/shared/workspace/connection';
import { type ComponentType, type ReactNode, useState } from 'react';
import type { BranchChangeItem } from '@porcelain/client/changes/rules';

export type BranchFileGrouping = ComponentType<{
  scope: ReviewScope;
  context: ConnectionContext;
  base: string | undefined;
  items: readonly BranchChangeItem[];
  row: (item: BranchChangeItem, extra?: ChangeRowExtra) => ReactNode;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
}>;

export function BranchIndex({
  scope,
  context,
  base,
  activeEntry,
  onOpen,
  sideLabel,
  onBase,
  grouping,
}: {
  grouping?: BranchFileGrouping | undefined;
  scope: ReviewScope;
  context: ConnectionContext;
  base: string | undefined;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  sideLabel: string;
  onBase: (base: string | undefined) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-2.5 pt-2">
        <BranchBasePicker
          scope={scope}
          connection={context.connection}
          base={base}
          onBase={onBase}
        />
      </div>
      <BranchFiles
        scope={scope}
        context={context}
        base={base}
        activeEntry={activeEntry}
        onOpen={onOpen}
        sideLabel={sideLabel}
        grouping={grouping}
      />
    </div>
  );
}

function BranchFiles({
  scope,
  context,
  base,
  activeEntry,
  onOpen,
  sideLabel,
  grouping,
}: {
  grouping: BranchFileGrouping | undefined;
  scope: ReviewScope;
  context: ConnectionContext;
  base: string | undefined;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  sideLabel: string;
}) {
  return (
    <BranchState scope={scope} context={context} base={base} quiet>
      {(branch) => (
        <BranchFileList
          scope={scope}
          context={context}
          base={base}
          branch={branch}
          activeEntry={activeEntry}
          onOpen={onOpen}
          sideLabel={sideLabel}
          grouping={grouping}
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
  grouping: Grouping,
}: {
  grouping: BranchFileGrouping | undefined;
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
  const { code, sections } = groupChangedFiles(items, apart, branchChangedFile);
  const head =
    branch.head.branch === null || branch.head.branch === undefined
      ? 'this commit'
      : refLabel(branch.head.branch);
  const commits = counted(branch.commits, 'commit');
  const allLabel = 'All branch changes';
  const row = (item: BranchChangeItem, extra?: ChangeRowExtra) => (
    <ChangeRow
      {...extra}
      key={item.path}
      path={item.path}
      document={{ kind: 'branch-file', path: item.path }}
      note={item.status}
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
            scope="Committed files only"
          />
          <SidebarDocumentRow
            label={allLabel}
            active={activeEntry === entryKey(BRANCH)}
            onOpen={() => onOpen(BRANCH)}
            plain={Grouping !== undefined}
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
              plain={Grouping !== undefined}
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
          {Grouping ? (
            <Grouping
              scope={scope}
              context={context}
              base={base}
              items={items}
              row={row}
              activeEntry={activeEntry}
              onOpen={onOpen}
            />
          ) : (
            <>
              {code.map((item) => row(item))}
              {sections.length > 0 && (
                <SidebarGroup
                  name="Supporting files"
                  count={items.length - code.length}
                  expanded={supporting}
                  onExpanded={setSupporting}
                  onAll={setSupporting}
                >
                  <SupportingSections
                    sections={sections}
                    row={(item) => row(item)}
                  />
                </SidebarGroup>
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </>
  );
}
