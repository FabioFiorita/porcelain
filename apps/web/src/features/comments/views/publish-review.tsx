import { useState, type ReactNode } from 'react';
import { openComments } from '@porcelain/client/comments/rules';
import { Button } from '@/components/ui/button';
import { useComments, type CommentOwner } from '../queries/comments';
import { CommentsDialog } from './comments-dialog';

function defaultTrigger(count: number, open: () => void) {
  return (
    <Button size="sm" variant="outline" onClick={open}>
      {count === 0 ? 'Review' : `Publish review (${count})`}
    </Button>
  );
}

export function PublishReviewButton({
  owner,
  reviewable = false,
  renderTrigger = defaultTrigger,
}: {
  owner: CommentOwner;
  reviewable?: boolean;
  renderTrigger?: (count: number, open: () => void) => ReactNode;
}) {
  const count = openComments(useComments(owner).view).length;
  const [open, setOpen] = useState(false);
  const offered = count > 0 || reviewable;
  if (!offered && !open) return null;
  return (
    <>
      {offered && renderTrigger(count, () => setOpen(true))}
      <CommentsDialog
        owner={owner}
        open={open}
        onOpenChange={setOpen}
        initialStep="publish"
      />
    </>
  );
}
