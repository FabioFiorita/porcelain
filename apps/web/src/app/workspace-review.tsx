import {
  ReviewWorkspace,
  ReviewIndex,
  ReviewBoundary,
  WorkspaceFramePending,
  comparesBranch,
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
import { SettledWorktree, WorktreeReads } from './worktree-reads';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { Atom } from 'effect/reactivity';
import { useDeferredValue } from 'react';
import { PREVIOUS_WORKTREE_MS } from '@/config/limits';
import { cn } from '@/shared/lib/utils';

type Props = Omit<
  ReviewWorkspaceProps,
  'review' | 'changesNavigation' | 'firstDocument'
>;

const reviewOwner = ({ context, worktree }: Props) =>
  `${context.connection.environmentId}:${worktree.id}`;

const heldLongEnough = Atom.family((_owner: string) =>
  Atom.make((get) => {
    const timer = setTimeout(() => get.setSelf(true), PREVIOUS_WORKTREE_MS);
    get.addFinalizer(() => clearTimeout(timer));
    return false;
  }).pipe(Atom.setIdleTTL(0)),
);

export function WorkspaceReview(next: Props) {
  const overdue = useAtomValue(heldLongEnough(reviewOwner(next)));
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
        branch={
          next.worktree.walkthroughTitle !== undefined ||
          comparesBranch(next.search.entry)
        }
      />
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col transition-opacity duration-slow',
          leaving && 'opacity-60 delay-100',
        )}
        inert={leaving}
      >
        <ReviewBoundary
          pending={pending}
          connection={props.context.connection}
          scope={{ projectId: props.projectId, worktreeId: props.worktree.id }}
          documentKey={reviewOwner(props)}
        >
          {!overdue && (
            <SettledWorktree
              projectId={props.projectId}
              worktreeId={props.worktree.id}
              context={props.context}
            />
          )}
          <WorkspaceReviewContent {...props} />
        </ReviewBoundary>
      </div>
      {leaving && (
        <div
          className="pending-shape absolute inset-0 z-10 flex bg-frame"
          style={{ animationDelay: `${PREVIOUS_WORKTREE_MS}ms` }}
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
