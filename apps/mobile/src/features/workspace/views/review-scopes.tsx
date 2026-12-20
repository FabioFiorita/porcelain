import { useRouter } from 'expo-router';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { commentCountsByPath } from '@porcelain/client/comments/rules';
import { counted, groupChangedFiles } from '@porcelain/client/changes/rules';
import { refLabel } from '@porcelain/client/history/rules';
import { Box } from '../../../components/ui/box';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { Text } from '../../../components/ui/text';
import type { ReviewComparison } from '../../../shared/rules/review-comparison';
import { useSupportingFilesApart } from '../../preferences/index';
import type { Workspace } from '../../projects/index';
import { useReviewMarks, useReviewSnapshot } from '../queries/review';
import { reviewFiles, snapshotChangeMarks } from '../rules/comparison';
import { reviewScopeSummary } from '../rules/changes-page';
import { reviewParams } from '../rules/navigation';
import { ChangedFileRows } from './changed-file-rows';
import { useDraftComments } from './line-comments';
import { useOpenReviewFile } from './open-review-file';
import { ReviewReadState } from './read-state';

const BRANCH = { kind: 'branch' } as const;
const WORKTREE = { kind: 'worktree' } as const;

type SnapshotRead = ReturnType<typeof useReviewSnapshot>;

export function useReviewScopes(workspace: Workspace) {
  const branch = useReviewSnapshot(workspace, BRANCH);
  const working = useReviewSnapshot(workspace, WORKTREE);
  const committed = Option.getOrUndefined(AsyncResult.value(branch.result));
  const dirty = Option.getOrUndefined(AsyncResult.value(working.result));
  const answer = committed?.kind === 'branch' ? committed.answer : undefined;
  const files = answer?.files.length ?? 0;
  const uncommitted =
    dirty?.kind === 'worktree' ? dirty.answer.changes.length : 0;
  return {
    branch,
    working,
    summary: reviewScopeSummary({
      base: answer?.base ? refLabel(answer.base.ref) : 'the default branch',
      commits: answer?.commits ?? 0,
      files,
      uncommitted,
    }),
    nothing:
      committed !== undefined &&
      dirty !== undefined &&
      files === 0 &&
      uncommitted === 0,
  };
}

export function ReviewScopes({
  workspace,
  scopes,
}: {
  workspace: Workspace;
  scopes: ReturnType<typeof useReviewScopes>;
}) {
  return (
    <>
      <ReviewScope
        workspace={workspace}
        title="Branch"
        comparison={BRANCH}
        read={scopes.branch}
      />
      <ReviewScope
        workspace={workspace}
        title="Uncommitted"
        comparison={WORKTREE}
        read={scopes.working}
      />
    </>
  );
}

function ReviewScope({
  workspace,
  title,
  comparison,
  read,
}: {
  workspace: Workspace;
  title: string;
  comparison: ReviewComparison;
  read: SnapshotRead;
}) {
  const router = useRouter();
  const openReviewFile = useOpenReviewFile(workspace.key);
  const drafts = useDraftComments(workspace);
  const apart = useSupportingFilesApart(workspace.connection);
  const snapshot = Option.getOrUndefined(AsyncResult.value(read.result));
  const marks = useReviewMarks(workspace, snapshot);
  const reviewed = Option.getOrUndefined(AsyncResult.value(marks.result));
  if (!snapshot)
    return AsyncResult.isFailure(read.result) ? (
      <ReviewReadState result={read.result} refresh={read.refresh} />
    ) : null;
  if (!reviewed)
    return AsyncResult.isFailure(marks.result) ? (
      <ReviewReadState result={marks.result} refresh={marks.refresh} />
    ) : null;
  const files = groupChangedFiles(
    reviewFiles(snapshot, reviewed),
    apart,
    (file) => file,
  ).ordered;
  if (files.length === 0) return null;
  return (
    <Box gap={2}>
      <Text variant="headline" tone="muted" accessibilityRole="header">
        {title}
      </Text>
      <Card>
        <Item
          title="All changes"
          description={counted(files.length, 'file')}
          leading={<Icon name="code" tone="muted" />}
          trailing={<Icon name="chevron" tone="muted" />}
          accessibilityLabel={`All ${title.toLowerCase()} changes, ${counted(files.length, 'file')}`}
          onPress={() =>
            router.push({
              pathname: '/review-changes',
              params: reviewParams(workspace.key, comparison),
            })
          }
        />
        <ChangedFileRows
          files={files}
          selected={undefined}
          changes={snapshotChangeMarks(read.result)}
          comments={commentCountsByPath(drafts)}
          onFile={(path) => openReviewFile({ path, comparison })}
        />
      </Card>
    </Box>
  );
}
