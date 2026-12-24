import type { ComponentType, ReactNode } from 'react';

import { useState } from 'react';
import { notify } from '@/shared/views/notify';
import { DiscardButton } from '@/features/git-actions/index';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TruncatedText } from '@/shared/views/truncated-text';
import { type ChangeScope } from '@/shared/workspace/search';
import { SegmentedTabs } from './segmented-tabs';
import { BranchBasePicker } from './branch-base-picker';
import { FileCodeIcon, GitBranchIcon } from 'lucide-react';
import { useChanges } from '@/features/changes/index';
import {
  ReviewedCount,
  SidebarGroup,
  SidebarDocumentRow,
} from './sidebar-section';
import { useToggleReviewed } from '../commands/reviewed';

import { usePrefetchReviewed, useReviewChangeItems } from '../queries/reviewed';
import {
  ALL_CHANGES,
  CODE_CHANGES,
  SUPPORTING_FILES,
  entryKey,
  openCommentLines,
  type OpenDocument,
} from '../rules/documents';

import {
  type ChangeList,
  type ReviewChangeItem,
  type ReviewScope,
  comparisonScope,
} from '@porcelain/client/changes/rules';

import { type BranchFileGrouping, BranchIndex } from './branch-index';
import { useDiffFocus } from '../store';
import { ChangeRow, type ChangeRowExtra } from './change-row';
import { useFileComments } from '@/features/comments/index';
import { worktreeChangeMarks } from '@porcelain/client/files/rules';

import {
  shownChangesText,
  groupChangedFiles,
  renamedFrom,
  sameNameFolders,
  worktreeChangedFile,
} from '@porcelain/client/changes/rules';
import { SupportingSections } from './supporting-files';
import { useSupportingFilesApart } from '@/features/preferences/index';
import { type ConnectionContext } from '@/shared/workspace/connection';

type WorkspaceChangesProps = {
  scope: ReviewScope;
  context: ConnectionContext;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
  sideLabel: string;
};
const CHANGE_SCOPES: readonly { value: ChangeScope; label: string }[] = [
  { value: 'uncommitted', label: 'Uncommitted' },
  { value: 'branch', label: 'Branch' },
];

type ScopeProps = {
  changeScope: ChangeScope;
  base: string | undefined;
  onChangeScope: (scope: ChangeScope) => void;
  onBase: (base: string | undefined) => void;
};

export type ReviewIndexProps = WorkspaceChangesProps & ScopeProps;

export type UncommittedFileGrouping = ComponentType<{
  base: string | undefined;
  scope: ReviewScope;
  context: ConnectionContext;
  paths: readonly string[];
  row: (path: string, extra?: ChangeRowExtra) => ReactNode;
  activeEntry: string | undefined;
  onOpen: OpenDocument;
}>;

export type ChangeGrouping = {
  branch: BranchFileGrouping;
  uncommitted: UncommittedFileGrouping;
};

export function ReviewIndex({
  grouping,
  scope,
  context,
  activeEntry,
  onOpen,
  sideLabel,
  changeScope,
  base,
  onChangeScope,
  onBase,
}: ReviewIndexProps & { grouping?: ChangeGrouping }) {
  const { connection } = context;
  usePrefetchReviewed(scope, context);
  const list = useChanges(scope, connection);
  const changes = useReviewChangeItems(scope, context, list);

  const branch = changeScope === 'branch';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-2.5 pt-2.5">
        <SegmentedTabs
          label="Changes to review"
          value={changeScope}
          onValue={onChangeScope}
          options={CHANGE_SCOPES}
        />
        {branch && (
          <BranchBasePicker
            scope={scope}
            connection={connection}
            base={base}
            onBase={onBase}
          />
        )}
      </div>
      {branch && (
        <BranchIndex
          scope={scope}
          context={context}
          base={base}
          activeEntry={activeEntry}
          onOpen={onOpen}
          sideLabel={sideLabel}
          grouping={grouping?.branch}
        />
      )}
      {!branch && (
        <LayersView
          scope={scope}
          context={context}
          activeEntry={activeEntry}
          onOpen={onOpen}
          sideLabel={sideLabel}
          list={list}
          changes={changes}
          grouping={grouping?.uncommitted}
          base={base}
          onBranch={() => onChangeScope('branch')}
        />
      )}
    </div>
  );
}

function LayersView({
  scope,
  context,
  activeEntry,
  onOpen,
  sideLabel,
  list,
  changes,
  grouping: Grouping,
  base,
  onBranch,
}: WorkspaceChangesProps & {
  base: string | undefined;
  onBranch: () => void;
  grouping: UncommittedFileGrouping | undefined;
  list: ChangeList;
  changes: readonly ReviewChangeItem[];
}) {
  const apart = useSupportingFilesApart(context.connection);
  const [groups, setGroups] = useState({
    changes: true,
    supporting: false,
  });
  const paths = list.changes.map((entry) => entry.path);
  const { code, sections } = groupChangedFiles(
    list.changes,
    apart,
    worktreeChangedFile,
  );
  const folders = sameNameFolders(paths);
  const changeByPath = new Map(changes.map((item) => [item.path, item]));
  const changeMarks = worktreeChangeMarks(list.changes);
  const reviewed = useToggleReviewed(scope, context, (notice) =>
    notify(notice),
  );
  const comments = useFileComments({
    scope,
    context,
    base,
    jump: openCommentLines(onOpen),
  });
  const current = useDiffFocus(scope.worktreeId, activeEntry);
  const [discard, setDiscard] = useState<{
    path: string;
    nonce: number;
  } | null>(null);
  const navigation = () => {
    if (paths.length === 0)
      return (
        <div className="flex flex-wrap items-center gap-2 px-2 py-1 text-caption text-muted-foreground">
          <span>No uncommitted changes</span>
          <Button variant="ghost" size="xs" onClick={onBranch}>
            See the branch
          </Button>
        </div>
      );
    if (Grouping)
      return (
        <Grouping
          base={base}
          scope={scope}
          context={context}
          paths={paths}
          row={renderChange}
          activeEntry={activeEntry}
          onOpen={onOpen}
        />
      );
    return (
      <>
        <SidebarDocumentRow
          label="All changes"
          active={activeEntry === entryKey(ALL_CHANGES)}
          onOpen={() => onOpen(ALL_CHANGES)}
        >
          <GitBranchIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <TruncatedText className="min-w-0 flex-1" text="All changes" />
          <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
            {paths.length}
          </span>
        </SidebarDocumentRow>
        {sections.length > 0 && (
          <SidebarDocumentRow
            label="Code changes"
            active={activeEntry === entryKey(CODE_CHANGES)}
            onOpen={() => onOpen(CODE_CHANGES)}
          >
            <FileCodeIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <TruncatedText className="min-w-0 flex-1" text="Code changes" />
            <span className="ml-auto text-2xs text-muted-foreground tabular-nums">
              {code.length}
            </span>
          </SidebarDocumentRow>
        )}
      </>
    );
  };
  const renderChange = (path: string, extra?: ChangeRowExtra) => (
    <ChangeRow
      {...extra}
      key={path}
      path={path}
      document={{ kind: 'change', path }}
      folder={folders.get(path)}
      oldPath={renamedFrom(changeByPath.get(path)?.comparisons ?? [])}
      changeStatus={changeMarks.files.get(path)}
      scopes={[
        ...new Set(
          list.changes
            .find((entry) => entry.path === path)
            ?.comparisons.map(comparisonScope),
        ),
      ]}
      reviewStatus={changeByPath.get(path)?.reviewStatus}
      active={activeEntry === entryKey({ kind: 'change', path })}
      current={current === path}
      onOpen={onOpen}
      sideLabel={sideLabel}
      writeBlock={reviewed.writeBlock}
      commentCount={comments.counts.get(path)}
      onComment={(composing) => comments.comment(path, composing)}
      canReview={
        changeByPath.get(path)?.fingerprint !== null &&
        changeByPath.get(path)?.fingerprint !== undefined
      }
      onReview={() =>
        reviewed.toggle({
          path,
          reviewed: changeByPath.get(path)?.reviewStatus === 'reviewed',
          fingerprint: changeByPath.get(path)?.fingerprint,
        })
      }
      onDiscard={() =>
        setDiscard((current) => ({
          path,
          nonce: (current?.nonce ?? 0) + 1,
        }))
      }
    />
  );
  return (
    <>
      {comments.summary}
      {comments.dialogs}
      <ScrollArea className="h-0 min-h-0 flex-1">
        <div className="px-2.5 pt-2 pb-3">
          {paths.length > 0 && (
            <ReviewedCount
              reviewed={
                paths.filter(
                  (path) => changeByPath.get(path)?.reviewStatus === 'reviewed',
                ).length
              }
              total={paths.length}
            />
          )}
          {shownChangesText(paths.length, list.omittedChanges) && (
            <p className="px-2 py-1 text-caption text-muted-foreground">
              {shownChangesText(paths.length, list.omittedChanges)}
            </p>
          )}
          {navigation()}
          {!Grouping && code.length > 0 && (
            <SidebarGroup
              name="Changed files"
              count={code.length}
              expanded={groups.changes}
              onExpanded={(changes) =>
                setGroups((current) => ({ ...current, changes }))
              }
              onAll={(expanded) =>
                setGroups({ changes: expanded, supporting: expanded })
              }
            >
              {code.map(({ path }) => renderChange(path))}
            </SidebarGroup>
          )}
          {!Grouping && sections.length > 0 && (
            <SidebarGroup
              name="Supporting files"
              count={paths.length - code.length}
              expanded={groups.supporting}
              onExpanded={(supporting) =>
                setGroups((current) => ({ ...current, supporting }))
              }
              onAll={(expanded) =>
                setGroups({ changes: expanded, supporting: expanded })
              }
            >
              <SidebarDocumentRow
                label="Open all supporting files"
                active={activeEntry === entryKey(SUPPORTING_FILES)}
                onOpen={() => onOpen(SUPPORTING_FILES)}
              >
                Open all supporting files
              </SidebarDocumentRow>
              <SupportingSections
                sections={sections}
                row={({ path }) => renderChange(path)}
              />
            </SidebarGroup>
          )}
          {discard && (
            <DiscardButton
              scope={scope}
              context={context}
              path={discard.path}
              signal={discard.nonce}
              hiddenTrigger
            />
          )}
        </div>
      </ScrollArea>
    </>
  );
}
