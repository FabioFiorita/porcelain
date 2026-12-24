import { useCommentEdit, useCommentList, useUnfinishedComment } from '../store';
import { notify } from '@/shared/views/notify';
import { useId } from 'react';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import {
  anchorLabel,
  type CommentAnchor,
  type DraftComment,
  type UnfinishedComment,
} from '@porcelain/client/comments/rules';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { arriveOnPress } from '@/shared/lib/motion';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useRemoveComment, useSaveComment } from '../commands/comments';
import type { CommentDraft } from '@porcelain/client/comments';
import { useBranchChanges, useReviewOverview } from '@/features/changes/index';
import { AsyncResult } from 'effect/reactivity';
import type { LineAnchor, CommentOwner } from '../queries/comments';

const MAX_LENGTH = 8000;

export type AskAgent = {
  waiting: boolean;
  failure: string | undefined;
  send: (text: string, onAsked: () => void) => void;
};

function focusAtEnd(textarea: HTMLTextAreaElement | null) {
  textarea?.focus();
  textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
}

function CommentComposer({
  owner,
  draft,
  text,
  original = '',
  arriving,
  onText,
  onArrived,
  label,
  submitLabel = 'Comment',
  ask,
  onSent,
  onDiscard,
  onLeave,
}: {
  owner: CommentOwner;
  draft: CommentDraft;
  text: string;
  original?: string;
  arriving: boolean;
  onText: (text: string) => void;
  onArrived: () => void;
  label: string;
  submitLabel?: string;
  ask?: AskAgent | undefined;
  onSent: (text: string, how: 'saved' | 'asked') => void;
  onDiscard: () => void;
  onLeave?: (() => void) | undefined;
}) {
  const trimmed = text.trim();
  const {
    waiting,
    failure,
    submit: save,
  } = useSaveComment(owner, draft, () => onSent(trimmed, 'saved'));
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const problem = failure ?? ask?.failure;
  const idle = Boolean(trimmed) && !waiting && !ask?.waiting && !writeBlock;
  const unsent = trimmed !== '' && trimmed !== original;
  const submit = () => {
    if (idle) void save(trimmed);
  };
  return (
    <div
      ref={arriveOnPress}
      className="flex flex-col gap-2 font-sans"
      data-comment-composer=""
    >
      <Textarea
        ref={arriving ? focusAtEnd : undefined}
        onFocus={arriving ? onArrived : undefined}
        value={text}
        maxLength={MAX_LENGTH}
        rows={2}
        aria-label={label}
        placeholder={
          ask ? 'Comment on these lines, or ask the agent' : 'Leave a comment'
        }
        className="min-h-14"
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            if (!unsent) {
              event.preventDefault();
              onDiscard();
            } else if (onLeave) {
              event.preventDefault();
              event.currentTarget.blur();
              onLeave();
            }
          }
          if (
            event.key === 'Enter' &&
            (event.metaKey || event.ctrlKey) &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <div className="flex items-center justify-end gap-2">
        {problem && (
          <p role="alert" className="mr-auto text-caption text-destructive">
            {problem}
          </p>
        )}
        <Button size="sm" variant="ghost" onClick={onDiscard}>
          {unsent ? 'Discard' : 'Cancel'}
        </Button>
        {ask && (
          <Button
            size="sm"
            variant="outline"
            disabled={!idle}
            aria-description={writeBlock}
            onClick={() => ask.send(trimmed, () => onSent(trimmed, 'asked'))}
          >
            Ask
          </Button>
        )}
        <Button
          size="sm"
          disabled={!idle}
          aria-description={writeBlock}
          onClick={submit}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

function IconAction({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: typeof PencilIcon;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        <Icon />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function MatchingLineJump({
  owner,
  anchor,
  navigate,
}: {
  owner: CommentOwner;
  anchor: LineAnchor;
  navigate: (surface: 'branch-file' | 'change') => void;
}) {
  const branch = useBranchChanges(
    owner.scope,
    owner.context.connection,
    owner.base,
  ).result;
  const overview = useReviewOverview(owner.scope, owner.context.connection);
  if (!AsyncResult.isSuccess(branch) || !AsyncResult.isSuccess(overview))
    return null;
  const committed = branch.value.files.some(
    (file) => file.path === anchor.path,
  );
  const dirty = overview.value.changes.some(
    (file) => file.path === anchor.path,
  );
  if (committed === dirty) return null;
  return (
    <JumpButton
      onClick={() => navigate(committed ? 'branch-file' : 'change')}
    />
  );
}

function JumpButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="xs" variant="link" onClick={onClick}>
      Go to lines
    </Button>
  );
}

function CommentPlace({
  anchor,
  location,
}: {
  anchor: CommentAnchor;
  location: string;
}) {
  return (
    <TruncatedText
      className={cn(
        'min-w-0 text-caption text-foreground-2',
        (anchor.kind === 'lines' || anchor.kind === 'file') && 'font-mono',
      )}
      text={location}
    />
  );
}

export function DraftCard({
  owner,
  comment,
  location,
  place,
  onLeave,
}: {
  owner: CommentOwner;
  comment: DraftComment;
  location?: string;
  place?: string | undefined;
  onLeave?: (() => void) | undefined;
}) {
  const own = useId();
  const edit = useCommentEdit(owner, comment, place ?? own);
  const { failure, gone, remove } = useRemoveComment(owner, comment.id);
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const published = comment.publication.status === 'published';
  const anchor = comment.anchor;
  const surface = anchor.kind === 'lines' ? anchor.surface : undefined;
  const navigate = (surface: NonNullable<LineAnchor['surface']>) => {
    if (anchor.kind === 'lines' && owner.jump) {
      onLeave?.();
      owner.jump(anchor, surface);
    }
  };
  if (gone) return null;
  if (edit.editing)
    return (
      <div className="flex flex-col gap-1.5">
        {location && <CommentPlace anchor={anchor} location={location} />}
        <CommentComposer
          owner={owner}
          draft={{ commentId: comment.id }}
          text={edit.text}
          original={comment.text}
          arriving={edit.arriving}
          onText={edit.write}
          onArrived={edit.arrived}
          label="Edit comment"
          submitLabel="Save"
          onSent={edit.saved}
          onDiscard={edit.discard}
        />
      </div>
    );
  return (
    <article
      ref={arriveOnPress}
      aria-label={location ? `Comment on ${location}` : 'Comment'}
      data-draft-comment={comment.id}
      className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2 font-sans"
    >
      <header className="flex min-h-6 items-center gap-2 text-caption text-muted-foreground">
        {location && <CommentPlace anchor={anchor} location={location} />}
        {published && comment.publication.status === 'published' ? (
          <a
            href={comment.publication.url}
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            Posted
          </a>
        ) : (
          <span>Draft</span>
        )}
        {comment.outdated && (
          <span className="text-warn">Outdated: the lines changed</span>
        )}
        {!published && (
          <span className="ml-auto flex items-center">
            <IconAction
              label="Edit comment"
              icon={PencilIcon}
              disabled={Boolean(writeBlock)}
              onClick={edit.start}
            />
            <IconAction
              label="Delete comment"
              icon={Trash2Icon}
              disabled={Boolean(writeBlock)}
              onClick={() => remove()}
            />
          </span>
        )}
      </header>
      <p className="text-ui whitespace-pre-wrap text-foreground">
        {comment.text}
      </p>
      {owner.jump &&
        location &&
        anchor.kind === 'lines' &&
        !comment.outdated &&
        (surface ? (
          <JumpButton onClick={() => navigate(surface)} />
        ) : (
          <MatchingLineJump owner={owner} anchor={anchor} navigate={navigate} />
        ))}
      {failure && (
        <p role="alert" className="text-caption text-destructive">
          {failure}
        </p>
      )}
    </article>
  );
}

export function UnfinishedCard({
  owner,
  comment,
}: {
  owner: CommentOwner;
  comment: UnfinishedComment;
}) {
  const { anchor } = comment;
  return (
    <section
      aria-label={`Unfinished comment on ${anchorLabel(anchor)}`}
      className="flex flex-col gap-1.5"
    >
      <CommentPlace anchor={anchor} location={anchorLabel(anchor)} />
      {anchor.kind === 'lines' && anchor.text.trim() !== '' && (
        <pre className="max-h-24 overflow-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-caption">
          {anchor.text}
        </pre>
      )}
      <NewComment owner={owner} box={{ id: comment.id, anchor }} />
    </section>
  );
}

export type CommentBox = {
  id: string;
  anchor: CommentAnchor;
  arriving?: boolean | undefined;
  changed?: boolean | undefined;
};

function NewComment({
  owner,
  box,
  ask,
  onArrived,
  onClose,
  onLeave,
}: {
  owner: CommentOwner;
  box: CommentBox;
  ask?: ((anchor: CommentAnchor) => AskAgent) | undefined;
  onArrived?: (() => void) | undefined;
  onClose?: (() => void) | undefined;
  onLeave?: (() => void) | undefined;
}) {
  const [, showComments] = useCommentList(owner.scope.worktreeId);
  const { anchor, text, write, drop, dropSent } = useUnfinishedComment(
    owner,
    box,
  );
  return (
    <>
      {box.changed && (
        <p className="font-sans text-caption text-warn">
          These lines changed since you started this comment.
        </p>
      )}
      <CommentComposer
        owner={owner}
        draft={{ anchor }}
        text={text}
        arriving={box.arriving ?? false}
        onText={write}
        onArrived={() => onArrived?.()}
        label="New comment"
        ask={ask?.(anchor)}
        onSent={(sent, how) => {
          dropSent(sent);
          onClose?.();
          if (how === 'saved')
            notify({
              title: 'Saved as draft',
              type: 'success',
              actionProps: {
                children: 'View comment',
                onClick: () => showComments(true),
              },
            });
        }}
        onDiscard={() => {
          drop();
          onClose?.();
        }}
        onLeave={onLeave}
      />
    </>
  );
}

export function CommentThread({
  owner,
  drafts,
  boxes,
  place,
  ask,
  onArrived,
  onClose,
  onLeave,
  className,
}: {
  owner: CommentOwner;
  drafts: readonly DraftComment[];
  boxes: readonly CommentBox[];
  place?: string | undefined;
  ask?: ((anchor: CommentAnchor) => AskAgent) | undefined;
  onArrived?: (() => void) | undefined;
  onClose: (id: string) => void;
  onLeave?: ((id: string) => void) | undefined;
  className?: string;
}) {
  if (drafts.length === 0 && boxes.length === 0) return null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {drafts.map((comment) => (
        <DraftCard
          key={comment.id}
          owner={owner}
          comment={comment}
          place={place}
        />
      ))}
      {boxes.map((box) => (
        <NewComment
          key={box.id}
          owner={owner}
          box={box}
          ask={ask}
          onArrived={onArrived}
          onClose={() => onClose(box.id)}
          onLeave={onLeave && (() => onLeave(box.id))}
        />
      ))}
    </div>
  );
}
