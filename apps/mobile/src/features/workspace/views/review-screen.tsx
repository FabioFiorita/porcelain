import type { ReviewComparison } from '../../../shared/rules/review-comparison';
import {
  mobileLayout,
  profileMobileScreen,
  startMobileNavigation,
} from '../../../shared/application/mobile-timing';
import { Box } from '../../../components/ui/box';
import { useRouter } from 'expo-router';
import { useShownUnderSheets } from '../../../shared/application/screen-shown';
import { ScrollView } from 'react-native';
import { useState } from 'react';
import { useAtom, useAtomValue, useAtomRefresh } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { readBranchBases } from '@porcelain/client/changes';
import { counted, groupChangedFiles } from '@porcelain/client/changes/rules';
import { refLabel } from '@porcelain/client/history/rules';
import { Empty } from '../../../components/ui/empty';
import { WorkspaceGate } from '../../projects/index';
import { Item } from '../../../components/ui/item';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { Separator } from '../../../components/ui/separator';
import { Button } from '../../../components/ui/button';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';

import { useReviewSnapshot, useReviewMarks } from '../queries/review';
import { reviewFiles, snapshotChangeMarks } from '../rules/comparison';
import { reviewParams } from '../rules/navigation';
import { ReviewReadState } from './read-state';
import { useUnfinishedComments } from '../../comments/index';
import { useDraftComments } from './line-comments';
import {
  commentCountsByPath,
  draftCountLabel,
  openComments,
  unfinishedCount,
  unfinishedCountLabel,
} from '@porcelain/client/comments/rules';
import {
  changesBesideFile,
  phoneReviewComparison,
  useReviewListOffset,
} from '../store';
import { ListDetail } from '../../../components/ui/list-detail';
import type { ListDetailMode } from '../../../shared/rules/list-detail';
import { ReviewFilePane } from './review-file-screen';
import { ComparisonMenu } from './comparison-menu';
import { ChangedFileRows, SupportingFilesCard } from './changed-file-rows';
import { useSupportingFilesApart } from '../../preferences/index';

export type ReviewPaneProps = {
  workspace?: string | undefined;
  mode?: ListDetailMode | undefined;
};
export function ReviewPane({ workspace, mode = 'stack' }: ReviewPaneProps) {
  const shown = useShownUnderSheets();
  if (!shown) return null;
  return profileMobileScreen(
    'changes',
    <WorkspaceGate expectedWorkspace={workspace} frame="pane" nested>
      {(selected) => (
        <PhoneReview key={selected.key} workspace={selected} mode={mode} />
      )}
    </WorkspaceGate>,
  );
}

function PhoneReview({
  workspace,
  mode,
}: {
  workspace: Workspace;
  mode: ListDetailMode;
}) {
  const router = useRouter();
  const [comparison, setComparison] = useAtom(
    phoneReviewComparison(workspace.key),
  );
  const [opened, setOpened] = useAtom(changesBesideFile(workspace.key));
  const first = useFirstReviewFile(workspace, comparison);
  const shown = opened ?? first;
  const navigation = (selected: string | undefined) => (
    <ReviewNavigation
      workspace={workspace}
      comparison={comparison}
      selected={selected}
      onComparison={(next) => {
        setComparison(next);
        setOpened(undefined);
      }}
      onFile={(path) =>
        mode === 'beside'
          ? setOpened(path)
          : router.push({
              pathname: '/review-file',
              params: { ...reviewParams(workspace.key, comparison), path },
            })
      }
      onAll={(files) => {
        if (!files) startMobileNavigation('all-changes');
        router.push({
          pathname: '/review-changes',
          params: {
            ...reviewParams(workspace.key, comparison),
            ...(files ? { files } : {}),
          },
        });
      }}
    />
  );
  if (mode === 'stack') return navigation(undefined);
  return (
    <ListDetail
      list={() => navigation(shown)}
      detail={
        shown ? (
          <ReviewFilePane
            key={`${shown}:${JSON.stringify(comparison)}`}
            workspace={workspace}
            path={shown}
            comparison={comparison}
          />
        ) : (
          <Empty title="Select a file" />
        )
      }
    />
  );
}

function useFirstReviewFile(
  workspace: Workspace,
  comparison: ReviewComparison,
) {
  const snapshot = Option.getOrUndefined(
    AsyncResult.value(useReviewSnapshot(workspace, comparison).result),
  );
  const marks = useReviewMarks(workspace, snapshot);
  const apart = useSupportingFilesApart(workspace.connection);
  const reviewed = Option.getOrUndefined(AsyncResult.value(marks.result));
  return snapshot && reviewed
    ? groupChangedFiles(reviewFiles(snapshot, reviewed), apart, (file) => file)
        .ordered[0]?.path
    : undefined;
}

type ReviewNavigationProps = {
  workspace: Workspace;
  selected?: string | undefined;
  comparison: ReviewComparison;
  onComparison: (comparison: ReviewComparison) => void;
  onFile: (path: string) => void;
  onAll: (files?: 'code') => void;
};

function ReviewNavigation({
  workspace,
  selected,
  comparison,
  onComparison,
  onFile,
  onAll,
}: ReviewNavigationProps) {
  const [comparisonWidth, setComparisonWidth] = useState<number>();
  const snapshotRead = useReviewSnapshot(workspace, comparison);
  const { result } = snapshotRead;
  const basesQuery = readBranchBases({
    connection: workspace.connection,
    scope: workspace.scope,
  });
  const bases = useAtomValue(basesQuery);
  const refreshBases = useAtomRefresh(basesQuery);
  const choices = Option.getOrUndefined(AsyncResult.value(bases));
  const reading = useReviewListOffset(
    JSON.stringify([workspace.key, comparison]),
  );
  const base =
    comparison.kind === 'branch'
      ? (comparison.base ??
        (AsyncResult.isSuccess(result) && result.value.kind === 'branch'
          ? result.value.answer.base?.ref
          : undefined) ??
        choices?.defaultRef ??
        undefined)
      : undefined;
  let label = 'Uncommitted';
  if (comparison.kind === 'branch') {
    if (base) label = `Branch · ${refLabel(base)}`;
    else if (AsyncResult.isInitial(result) || result.waiting) label = 'Branch';
    else if (AsyncResult.isFailure(result)) label = 'Branch · Base unavailable';
    else label = 'Branch · No base';
  }
  return (
    <Box className="flex-1" surface="background" collapsable={false}>
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="w-full max-w-3xl self-center grow gap-6 p-4"
        contentOffset={{ x: 0, y: reading.initialOffset }}
        onScroll={(event) =>
          reading.onScrollOffset(event.nativeEvent.contentOffset.y)
        }
        scrollEventThrottle={100}
      >
        <Box gap={2}>
          <Box
            className="flex-row items-center justify-between"
            gap={2}
            onLayout={({ nativeEvent: { layout } }) =>
              setComparisonWidth(layout.width * 0.58)
            }
          >
            <Text variant="headline" tone="muted" accessibilityRole="header">
              Changed files
            </Text>
            <ComparisonMenu
              comparison={comparison}
              label={label}
              maximumWidth={comparisonWidth}
              base={base}
              bases={choices?.bases ?? []}
              onComparison={onComparison}
            />
          </Box>
          {AsyncResult.isFailure(bases) && !choices ? (
            <Box className="flex-row flex-wrap items-center" gap={2}>
              <Text variant="caption" tone="muted">
                Base branches could not be read.
              </Text>
              <Button
                label="Read branches again"
                variant="tonal"
                size="sm"
                onPress={refreshBases}
              />
            </Box>
          ) : null}
          {!AsyncResult.isFailure(bases) &&
          !bases.waiting &&
          choices?.bases.length === 0 ? (
            <Text variant="caption" tone="muted">
              No base branches available.
            </Text>
          ) : null}
          <ChangedFiles
            workspace={workspace}
            selected={selected}
            snapshotRead={snapshotRead}
            onFile={onFile}
            onAll={onAll}
            onBranch={() => onComparison({ kind: 'branch' })}
          />
        </Box>
      </ScrollView>
    </Box>
  );
}

function ChangedFiles({
  workspace,
  selected,
  snapshotRead,
  onFile,
  onAll,
  onBranch,
}: {
  workspace: Workspace;
  selected: string | undefined;
  snapshotRead: ReturnType<typeof useReviewSnapshot>;
  onFile: (path: string) => void;
  onAll: (files?: 'code') => void;
  onBranch: () => void;
}) {
  const snapshot = Option.getOrUndefined(
    AsyncResult.value(snapshotRead.result),
  );
  const marks = useReviewMarks(workspace, snapshot);
  const drafts = useDraftComments(workspace);
  const apart = useSupportingFilesApart(workspace.connection);
  const router = useRouter();
  const counts = commentCountsByPath(drafts);
  const draftCount = openComments(drafts).length;
  const unfinished = unfinishedCount(useUnfinishedComments(workspace), drafts);
  const written = [
    ...(draftCount > 0 ? [draftCountLabel(draftCount)] : []),
    ...(unfinished > 0 ? [unfinishedCountLabel(unfinished)] : []),
  ];
  if (!snapshot)
    return (
      <ReviewReadState
        result={snapshotRead.result}
        refresh={snapshotRead.refresh}
      />
    );
  const reviewed = Option.getOrUndefined(AsyncResult.value(marks.result));
  if (!reviewed)
    return <ReviewReadState result={marks.result} refresh={marks.refresh} />;
  const files = reviewFiles(snapshot, reviewed);
  const { code, sections } = groupChangedFiles(files, apart, (file) => file);
  const rows = {
    selected,
    changes: snapshotChangeMarks(snapshotRead.result),
    comments: counts,
    onFile,
  };
  const branch = snapshot.kind === 'branch' ? snapshot.answer : undefined;
  return (
    <>
      {snapshot.kind === 'branch' ? (
        <Text variant="caption" tone="muted">
          {branch?.base
            ? `${branch.head.branch ? refLabel(branch.head.branch) : 'Detached HEAD'} compared with ${refLabel(branch.base.ref)} · ${branch.commits} commits`
            : 'No comparison base is available. Choose a base from the Branch menu.'}
        </Text>
      ) : null}
      {written.length > 0 ? (
        <Card>
          <Item
            title={written.join(' · ')}
            leading={<Icon name="comment" tone="muted" />}
            trailing={<Icon name="chevron" tone="muted" />}
            testID="review-publish-comments"
            accessibilityLabel={`Publish review, ${written.join(', ')}`}
            onPress={() =>
              router.push({
                pathname: '/publish-comments',
                params: { workspace: workspace.key },
              })
            }
          />
        </Card>
      ) : null}
      {files.length === 0 ? (
        <Empty
          {...(snapshot.kind === 'worktree'
            ? {
                title: 'No uncommitted changes',
                action: { label: 'See the branch', onPress: onBranch },
              }
            : { title: 'No changes' })}
        />
      ) : (
        <Card>
          <Item
            title="All changes"
            description={counted(files.length, 'file')}
            leading={<Icon name="code" tone="muted" />}
            trailing={<Icon name="chevron" tone="muted" />}
            testID="review-all-changes"
            onPress={() => onAll()}
          />
          {sections.length > 0 ? (
            <>
              <Separator inset="leading" />
              <Item
                title="Code changes"
                description={counted(code.length, 'file')}
                leading={<Icon name="code" tone="muted" />}
                trailing={<Icon name="chevron" tone="muted" />}
                testID="review-code-changes"
                onPress={() => onAll('code')}
              />
            </>
          ) : null}
          <ChangedFileRows
            {...rows}
            files={code}
            onFirstLayout={mobileLayout('changes-first-file')}
          />
        </Card>
      )}
      {sections.length > 0 ? (
        <SupportingFilesCard
          {...rows}
          workspace={workspace.key}
          sections={sections}
        />
      ) : null}
    </>
  );
}
