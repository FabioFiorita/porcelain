import {
  ReviewWorkspace,
  ReviewIndex,
  ReviewBoundary,
  WorkspaceFramePending,
  comparesBranch,
  firstDocumentTitleOwner,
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
import { SettledWorktree, WorktreeReads } from './worktree-reads';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { useDeferredValue, useState } from 'react';
import { LONG_WAIT_MS } from '@/config/limits';
import { HeldPage } from '@/shared/views/held-page';

type Props = Omit<
  ReviewWorkspaceProps,
  'review' | 'changesNavigation' | 'firstDocument'
>;

const reviewOwner = ({ context, worktree }: Props) =>
  `${context.connection.environmentId}:${worktree.id}`;

export function WorkspaceReview(next: Props) {
  const owner = reviewOwner(next);
  const [atOnce, setAtOnce] = useState<string | undefined>(owner);
  const overdue = useAtomValue(waitedLong(owner));
  const searchOpen = useAtomValue(searching);
  const previous = useDeferredValue(next);
  const behind = reviewOwner(previous) !== owner;
  const hurried = atOnce === owner || (behind && searchOpen);
  if (atOnce !== (hurried ? owner : undefined))
    setAtOnce(hurried ? owner : undefined);
  const leaving = behind && !hurried;
  const props = leaving ? previous : next;
  const pending = (
    <WorkspaceFramePending
      search={next.search}
      walkthroughTitle={next.worktree.walkthroughTitle}
    />
  );
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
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
      <HeldPage held={leaving} onShowNext={() => setAtOnce(owner)}>
        <ReviewBoundary
          pending={pending}
          connection={props.context.connection}
          scope={{ projectId: props.projectId, worktreeId: props.worktree.id }}
          documentKey={reviewOwner(props)}
          ready
        >
          {!overdue && !leaving && !hurried && (
            <SettledWorktree
              projectId={props.projectId}
              worktreeId={props.worktree.id}
              context={props.context}
            />
          )}
          <WorkspaceReviewContent {...props} />
        </ReviewBoundary>
      </HeldPage>
      {leaving && (
        <div
          className="pending-shape absolute inset-0 z-10 flex bg-frame"
          style={{ animationDelay: `${LONG_WAIT_MS}ms` }}
        >
          {pending}
        </div>
      )}
    </div>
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
