import {
  ReviewWorkspace,
  ReviewIndex,
  ReviewBoundary,
  AlreadyRead,
  WorkspaceFramePending,
  comparesBranch,
  firstDocumentTitleOwner,
  drawnOnce,
  waitedLong,
  type FirstDocument,
  type ReviewWorkspaceProps,
} from '@/features/workspace/index';
import {
  ReviewDocument,
  WalkthroughIndex,
  useWalkthroughTabTitle,
  useWorktreeFirstDocument,
} from '@/features/walkthroughs/index';
import { searching } from '@/features/files/index';
import { useSettledWorktree, WorktreeReads } from './worktree-reads';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { useState } from 'react';
import { HeldPage } from '@/shared/views/held-page';

type Props = Omit<
  ReviewWorkspaceProps,
  'review' | 'changesNavigation' | 'firstDocument'
>;

const reviewOwner = ({ context, worktree }: Props) =>
  `${context.connection.environmentId}:${worktree.id}`;

export function WorkspaceReview(next: Props) {
  const owner = reviewOwner(next);
  const [shown, setShown] = useState(next);
  const behind = reviewOwner(shown) !== owner;
  const drawn = useAtomValue(drawnOnce(behind ? owner : ''));
  const overdue = useAtomValue(waitedLong(behind ? owner : ''));
  const searchOpen = useAtomValue(searching);
  const settled = useSettledWorktree(
    { projectId: next.projectId, worktreeId: next.worktree.id },
    next.context,
  );
  const leaving = behind && !searchOpen && !overdue && !(drawn && settled);
  if (!leaving && shown !== next) setShown(next);
  const props = leaving ? shown : next;
  return (
    <>
      <WorktreeReads
        projectId={next.projectId}
        worktreeId={next.worktree.id}
        context={next.context}
        base={next.search.base}
        branch={
          next.worktree.walkthroughTitle !== undefined ||
          comparesBranch(next.search.entry)
        }
      />
      <HeldPage held={leaving} onShowNext={() => setShown(next)}>
        <ReviewBoundary
          pending={
            <WorkspaceFramePending
              search={next.search}
              walkthroughTitle={next.worktree.walkthroughTitle}
            />
          }
          connection={props.context.connection}
          scope={{ projectId: props.projectId, worktreeId: props.worktree.id }}
          documentKey={reviewOwner(props)}
          ready
        >
          <AlreadyRead value={settled}>
            <WorkspaceReviewContent {...props} />
          </AlreadyRead>
        </ReviewBoundary>
      </HeldPage>
    </>
  );
}

function WorkspaceReviewContent(props: Props) {
  const scope = { projectId: props.projectId, worktreeId: props.worktree.id };
  const worktreeFirstDocument = useWorktreeFirstDocument(scope, props.context);
  const walkthroughTitle = useWalkthroughTabTitle(scope, props.context);
  useAtomMount(
    firstDocumentTitleOwner({
      worktreeId: props.worktree.id,
      title: walkthroughTitle,
    }),
  );
  const knownGuide = props.worktree.walkthroughTitle !== undefined;
  const firstDocument: FirstDocument = {
    pending: worktreeFirstDocument.pending && !knownGuide,
    guided: worktreeFirstDocument.pending
      ? knownGuide
      : worktreeFirstDocument.guided,
  };
  return (
    <ReviewWorkspace
      {...props}
      review={ReviewDocument}
      changesNavigation={firstDocument.guided ? WalkthroughIndex : ReviewIndex}
      firstDocument={firstDocument}
    />
  );
}
