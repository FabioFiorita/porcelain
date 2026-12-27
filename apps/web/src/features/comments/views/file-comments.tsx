import { useState } from 'react';
import {
  anchorPath,
  anchorLabel,
  commentCountsByPath,
  commentsAt,
  newCommentId,
  openComments,
  unfinishedCount,
  unfinishedCountLabel,
} from '@porcelain/client/comments/rules';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useComments, type CommentOwner } from '../queries/comments';
import { CommentThread, DraftCard } from './comment-thread';
import { useCommentList, useUnfinishedComments } from '../store';

const fileAnchor = (path: string) => ({ kind: 'file' as const, path });

function FileCommentDialog({
  owner,
  path,
  composing,
  onCompose,
  onClose,
}: {
  owner: CommentOwner;
  path: string | undefined;
  composing: boolean;
  onCompose: () => void;
  onClose: () => void;
}) {
  const { view } = useComments(owner);
  const anchor = path === undefined ? undefined : fileAnchor(path);
  const id = anchor && newCommentId(anchor);
  const kept = useUnfinishedComments(owner).some(
    (comment) => comment.id === id,
  );
  const drafts =
    path === undefined
      ? []
      : commentsAt(view, (anchor) => anchorPath(anchor) === path);
  return (
    <Dialog
      open={path !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[min(92vw,34rem)]">
        <DialogHeader>
          <DialogTitle>
            <span className="font-mono text-ui">{path}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-2 overflow-auto">
          {drafts.map((comment) => (
            <DraftCard
              key={comment.id}
              owner={owner}
              comment={comment}
              location={anchorLabel(comment.anchor)}
              onLeave={onClose}
            />
          ))}
        </div>
        {!composing && !kept && (
          <Button size="sm" variant="outline" onClick={onCompose}>
            Add file comment
          </Button>
        )}
        {(composing || kept) && anchor && id && (
          <CommentThread
            owner={owner}
            drafts={[]}
            boxes={[{ id, anchor, arriving: true }]}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function useFileComments(owner: CommentOwner) {
  const { view } = useComments(owner);
  const [dialog, setDialog] = useState<{ path: string; composing: boolean }>();
  const [, setListOpen] = useCommentList(owner.scope.worktreeId);
  const count = openComments(view).length;
  const unfinished = unfinishedCount(useUnfinishedComments(owner), view);
  return {
    counts: commentCountsByPath(view),
    comment: (path: string, composing: boolean) =>
      setDialog({ path, composing }),
    summary:
      count + unfinished > 0 ? (
        <div className="shrink-0 border-b px-2 py-1">
          {count > 0 && (
            <Button size="xs" variant="ghost" onClick={() => setListOpen(true)}>
              Comments ({count})
            </Button>
          )}
          {unfinished > 0 && (
            <Button size="xs" variant="ghost" onClick={() => setListOpen(true)}>
              {unfinishedCountLabel(unfinished)}
            </Button>
          )}
        </div>
      ) : null,
    dialogs: (
      <FileCommentDialog
        owner={owner}
        path={dialog?.path}
        composing={dialog?.composing ?? false}
        onCompose={() => {
          if (dialog) setDialog({ ...dialog, composing: true });
        }}
        onClose={() => setDialog(undefined)}
      />
    ),
  };
}
