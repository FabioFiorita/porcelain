import {
  useCommentEdit,
  useCommentList,
  useNewComment,
  type CommentWriting,
} from '../store';
import { notify } from '@/shared/views/notify';
import { useId } from 'react';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import type {
  CommentAnchor,
  DraftComment,
} from '@porcelain/client/comments/rules';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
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

function CommentComposer({
  owner,
  draft,
  writing,
  onText,
  onFocused,
  label,
  submitLabel = 'Comment',
  ask,
  onAsked,
  onSaved,
  onClose,
}: {
  owner: CommentOwner;
  draft: CommentDraft;
  writing: CommentWriting;
  onText: (text: string) => void;
  onFocused: () => void;
  label: string;
  submitLabel?: string;
  ask?: AskAgent | undefined;
  onAsked?: () => void;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const { text } = writing;
  const {
    waiting,
    failure,
    submit: save,
  } = useSaveComment(owner, draft, onSaved ?? onClose);
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const trimmed = text.trim();
  const problem = failure ?? ask?.failure;
  const idle = Boolean(trimmed) && !waiting && !ask?.waiting && !writeBlock;
  const submit = () => {
    if (idle) void save(trimmed);
  };
  return (
    <div className="flex flex-col gap-2 font-sans" data-comment-composer="">
      <Textarea
        autoFocus={writing.focus}
        onFocus={writing.focus ? onFocused : undefined}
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
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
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
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        {ask && (
          <Button
            size="sm"
            variant="outline"
            disabled={!idle}
            aria-description={writeBlock}
            onClick={() => ask.send(trimmed, onAsked ?? onClose)}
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

export function DraftCard({
  owner,
  comment,
  location,
  writing,
  onLeave,
}: {
  owner: CommentOwner;
  comment: DraftComment;
  location?: string;
  writing?: string | undefined;
  onLeave?: (() => void) | undefined;
}) {
  const own = useId();
  const { edit, start, write, focused, stop } = useCommentEdit(
    writing ?? own,
    comment.id,
  );
  const { failure, waiting, remove } = useRemoveComment(owner, comment.id);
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
  if (edit)
    return (
      <CommentComposer
        owner={owner}
        writing={edit}
        onText={write}
        onFocused={focused}
        label="Edit comment"
        submitLabel="Save"
        draft={{ commentId: comment.id }}
        onClose={stop}
      />
    );
  return (
    <article
      aria-label={location ? `Comment on ${location}` : 'Comment'}
      data-draft-comment={comment.id}
      className="flex flex-col gap-1 rounded-md border bg-card px-3 py-2 font-sans"
    >
      <header className="flex min-h-6 items-center gap-2 text-caption text-muted-foreground">
        {location && (
          <TruncatedText
            className={cn(
              'min-w-0 text-foreground-2',
              (comment.anchor.kind === 'lines' ||
                comment.anchor.kind === 'file') &&
                'font-mono',
            )}
            text={location}
          />
        )}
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
          <span className="text-warn">Outdated · the lines changed</span>
        )}
        {!published && (
          <span className="ml-auto flex items-center">
            <IconAction
              label="Edit comment"
              icon={PencilIcon}
              disabled={Boolean(writeBlock)}
              onClick={() => start(comment.text)}
            />
            <IconAction
              label="Delete comment"
              icon={Trash2Icon}
              disabled={Boolean(writeBlock) || waiting}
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

function NewComment({
  owner,
  anchor,
  writing,
  ask,
  onClose,
  onSaved,
}: {
  ask: AskAgent | undefined;
  owner: CommentOwner;
  anchor: CommentAnchor;
  writing: string | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const own = useId();
  const { text, focus, write, focused, clear } = useNewComment(writing ?? own);
  const close = () => {
    clear();
    onClose();
  };
  return (
    <CommentComposer
      owner={owner}
      writing={{ text, focus }}
      onText={write}
      onFocused={focused}
      label="New comment"
      draft={{ anchor }}
      ask={ask}
      onAsked={close}
      onClose={close}
      onSaved={() => {
        clear();
        onSaved();
      }}
    />
  );
}

export function CommentThread({
  owner,
  drafts,
  anchor,
  composing,
  writing,
  ask,
  onClose,
  className,
}: {
  ask?: AskAgent | undefined;
  owner: CommentOwner;
  drafts: readonly DraftComment[];
  anchor: CommentAnchor | undefined;
  composing: boolean;
  writing?: string | undefined;
  onClose: () => void;
  className?: string;
}) {
  const [, showComments] = useCommentList(owner.scope.worktreeId);
  const saved = () => {
    onClose();
    notify({
      title: 'Saved as draft',
      type: 'success',
      actionProps: {
        children: 'View comment',
        onClick: () => showComments(true),
      },
    });
  };
  if (drafts.length === 0 && !composing) return null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {drafts.map((comment) => (
        <DraftCard
          key={comment.id}
          owner={owner}
          comment={comment}
          writing={writing}
        />
      ))}
      {composing && anchor && (
        <NewComment
          owner={owner}
          anchor={anchor}
          writing={writing}
          ask={ask}
          onClose={onClose}
          onSaved={saved}
        />
      )}
    </div>
  );
}
