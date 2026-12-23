import { useAtomRefresh, useAtomSet, useAtomValue } from '@effect/atom-react';
import type { ReactNode } from 'react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { readTextFile } from '@porcelain/client/files';
import type { ReviewComparison } from '../../../shared/rules/review-comparison';
import {
  mobileLayout,
  profileMobileScreen,
} from '../../../shared/application/mobile-timing';
import { Box } from '../../../components/ui/box';
import { Empty } from '../../../components/ui/empty';
import { Screen } from '../../../components/ui/screen';
import { Text } from '../../../components/ui/text';
import type { TopBarAction } from '../../../components/ui/top-bar-items';
import { WorkspaceGate, type Workspace } from '../../projects/index';
import { changePageDiffs, useReviewSnapshot } from '../queries/review';
import {
  changeEntries,
  changesSummary,
  walkthroughChangeEntries,
  type ComparedEntry,
} from '../rules/changes-page';
import {
  chunkState,
  diffChunk,
  partState,
  sourceBody,
  type DiffPageState,
} from '../rules/diff-page';
import { codeFirstSnapshot, type ReviewSnapshot } from '../rules/comparison';
import { useSupportingFilesApart } from '../../preferences/index';
import { useOpenReviewFile } from './open-review-file';
import { DiffPage, DiffPagePart, type DiffPagePartProps } from './diff-page';
import { ReviewReadState } from './read-state';
import { LineSelectionBar } from './line-comments';
import { ReviewedToggle } from './reviewed-toggle';

export function ChangesPageScreen({
  workspaceKey,
  comparison,
  walkthrough,
  codeOnly,
}: {
  walkthrough?: boolean | undefined;
  codeOnly?: boolean | undefined;
  workspaceKey?: string | undefined;
  comparison: ReviewComparison;
}) {
  const screen = (
    <Screen layout="fixed">
      <WorkspaceGate
        expectedWorkspace={workspaceKey ?? ''}
        changed={<Empty title="Review unavailable" />}
      >
        {(workspace) => (
          <ChangesPage
            key={`${workspace.key}:${JSON.stringify(comparison)}`}
            workspace={workspace}
            comparison={comparison}
            walkthrough={walkthrough}
            codeOnly={codeOnly}
          />
        )}
      </WorkspaceGate>
    </Screen>
  );
  return walkthrough || codeOnly
    ? screen
    : profileMobileScreen('all-changes', screen);
}

type ChangesReading = {
  page: string;
  title: string;
  only: readonly string[];
  header: ReactNode;
  actions: readonly TopBarAction[];
  empty: { title: string };
};

type ChangesPageProps = {
  workspace: Workspace;
  comparison: ReviewComparison;
  reading?: ChangesReading | undefined;
  walkthrough?: boolean | undefined;
  codeOnly?: boolean | undefined;
};

const WORKTREE = { kind: 'worktree' } as const;

export function ChangesPage(props: ChangesPageProps) {
  return props.walkthrough ? (
    <WalkthroughChanges {...props} />
  ) : (
    <ComparisonChanges {...props} />
  );
}

function ComparisonChanges(props: ChangesPageProps) {
  const snapshot = useReviewSnapshot(props.workspace, props.comparison);
  const apart = useSupportingFilesApart(props.workspace.connection);
  const value = Option.getOrUndefined(AsyncResult.value(snapshot.result));
  if (!value)
    return (
      <ReviewReadState result={snapshot.result} refresh={snapshot.refresh} />
    );
  const files = changeEntries(codeFirstSnapshot(value, apart, props.codeOnly))
    .filter(
      (file) =>
        props.reading === undefined || props.reading.only.includes(file.path),
    )
    .map((file) => ({
      ...file,
      diffKey: file.key,
      comparison: props.comparison,
    }));
  return (
    <ChangesReader
      {...props}
      files={files}
      markable={props.reading ? undefined : value}
      summary={changesSummary(value, files.length, {
        wholeList: props.reading === undefined && !props.codeOnly,
        codeOnly: props.codeOnly === true,
      })}
    />
  );
}

function WalkthroughChanges(props: ChangesPageProps) {
  const branch = useReviewSnapshot(props.workspace, props.comparison);
  const working = useReviewSnapshot(props.workspace, WORKTREE);
  const apart = useSupportingFilesApart(props.workspace.connection);
  const branchValue = Option.getOrUndefined(AsyncResult.value(branch.result));
  const workingValue = Option.getOrUndefined(AsyncResult.value(working.result));
  if (!branchValue)
    return <ReviewReadState result={branch.result} refresh={branch.refresh} />;
  if (!workingValue)
    return (
      <ReviewReadState result={working.result} refresh={working.refresh} />
    );
  const files = walkthroughChangeEntries(
    codeFirstSnapshot(branchValue, apart),
    codeFirstSnapshot(workingValue, apart),
    props.reading?.only,
  );
  const hasBranch = files.some((file) => file.comparison.kind === 'branch');
  const hasWorking = files.some((file) => file.comparison.kind === 'worktree');
  const subtitle = hasBranch ? 'Branch' : 'Uncommitted';
  return (
    <ChangesReader
      {...props}
      files={files}
      summary={{
        subtitle: hasBranch && hasWorking ? 'Branch and uncommitted' : subtitle,
        description: `${files.length} ${files.length === 1 ? 'change' : 'changes'}`,
      }}
    />
  );
}

function ChangesReader({
  workspace,
  comparison,
  reading,
  files,
  summary,
  walkthrough,
  codeOnly,
  markable,
}: ChangesPageProps & {
  files: ComparedEntry[];
  markable?: ReviewSnapshot | undefined;
  summary: { subtitle: string; description: string };
}) {
  const openReviewFile = useOpenReviewFile(workspace.key);
  const page = JSON.stringify([
    'changes',
    workspace.key,
    comparison,
    ...(walkthrough ? ['walkthrough'] : []),
    ...(codeOnly ? ['code'] : []),
    reading?.page ?? null,
  ]);
  return (
    <DiffPage
      page={page}
      overlay={<LineSelectionBar workspace={workspace} page={page} />}
      title={reading?.title ?? (codeOnly ? 'Code changes' : 'All changes')}
      subtitle={summary.subtitle}
      actions={reading?.actions ?? []}
      files={files}
      onFirstHeadingLayout={
        walkthrough || reading || codeOnly
          ? undefined
          : mobileLayout('all-changes-first-heading')
      }
      header={() =>
        reading?.header ?? (
          <Box divider="bottom" paddingX={4} paddingY={3}>
            <Text variant="caption" tone="muted">
              {summary.description}
            </Text>
          </Box>
        )
      }
      empty={
        reading ? (
          <Empty {...reading.empty} />
        ) : (
          <Empty title={codeOnly ? 'No code changes' : 'No changes'} />
        )
      }
      onOpenFile={(file) =>
        openReviewFile({
          path: file.path,
          comparison: file.comparison,
          scope: file.scope,
        })
      }
      part={(props) => {
        const group = files.filter(
          (file) => file.comparison.kind === props.file.comparison.kind,
        );
        return (
          <ChangePart
            {...props}
            page={page}
            workspace={workspace}
            comparison={props.file.comparison}
            headingAction={
              markable ? (
                <ReviewedToggle
                  workspace={workspace}
                  snapshot={markable}
                  path={props.file.path}
                />
              ) : undefined
            }
            keys={diffChunk(
              group.map((file) => file.diffKey),
              group.findIndex((file) => file.key === props.file.key),
            )}
          />
        );
      }}
    />
  );
}

type ChangePartProps = DiffPagePartProps<ComparedEntry> & {
  page: string;
  workspace: Workspace;
  comparison: ReviewComparison;
  keys: readonly string[];
  headingAction: ReactNode;
};

function ChangePart(props: ChangePartProps) {
  const { read } = props.file;
  if (read.kind === 'untracked') return <UntrackedPart {...props} />;
  if (read.kind === 'notice')
    return (
      <DiffPagePart {...props} state={{ kind: 'notice', title: read.title }} />
    );
  return <ChunkPart {...props} />;
}

function ChunkPart({
  workspace,
  comparison,
  keys,
  page,
  ...props
}: ChangePartProps) {
  const query = changePageDiffs({ workspace, comparison, keys });
  const result = useAtomValue(query);
  const refresh = useAtomSet(query);
  return (
    <DiffPagePart
      {...props}
      comments={{ workspace, page }}
      state={chunkState(result, props.file.diffKey, refresh)}
    />
  );
}

function UntrackedPart({ workspace, page, ...props }: ChangePartProps) {
  const query = readTextFile({
    connection: workspace.connection,
    scope: workspace.scope,
    path: props.file.path,
  });
  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);
  return (
    <DiffPagePart
      {...props}
      comments={{ workspace, page }}
      state={untrackedState(result, refresh)}
    />
  );
}

function untrackedState(
  result: AsyncResult.AsyncResult<
    { text: string } | { kind: string; reason: string },
    unknown
  >,
  retry: () => void,
): DiffPageState {
  return partState(result, retry, (value) =>
    'kind' in value
      ? { kind: 'notice', title: value.reason }
      : sourceBody(value.text),
  );
}
