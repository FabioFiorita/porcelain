import {
  ReviewWorkspace,
  ReviewIndex,
  ReviewBoundary,
  WorkspaceFramePending,
  firstDocumentTitleOwner,
  type FirstDocument,
  type ReviewWorkspaceProps,
} from '@/features/workspace/index';
import {
  ReviewDocument,
  WalkthroughIndex,
  useWalkthroughTabTitle,
  useWorktreeFirstDocument,
} from '@/features/walkthroughs/index';
import { WorktreeReads } from './worktree-reads';
import { useAtomMount } from '@effect/atom-react';
import { useDeferredValue } from 'react';
import { PENDING_SHAPE_DELAY_MS } from '@/config/limits';

type Props = Omit<
  ReviewWorkspaceProps,
  'review' | 'changesNavigation' | 'firstDocument'
>;

const reviewOwner = ({ context, worktree }: Props) =>
  `${context.connection.environmentId}:${worktree.id}`;

export function WorkspaceReview(next: Props) {
  const previous = useDeferredValue(next);
  const leaving = reviewOwner(previous) !== reviewOwner(next);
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
      />
      <div className="contents" inert={leaving}>
        <ReviewBoundary
          pending={pending}
          connection={props.context.connection}
          scope={{ projectId: props.projectId, worktreeId: props.worktree.id }}
          documentKey={reviewOwner(props)}
        >
          <WorkspaceReviewContent {...props} />
        </ReviewBoundary>
      </div>
      {leaving && (
        <div
          className="pending-shape absolute inset-0 z-10 flex bg-frame"
          style={{ animationDelay: `${PENDING_SHAPE_DELAY_MS}ms` }}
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
