import { useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowLeftIcon, ExternalLinkIcon } from 'lucide-react';
import {
  anchorLabel,
  generalReviewNote,
  inlineReviewLocation,
  openComments,
  postedComments,
  postedReview,
  READING_PULL_REQUEST,
  reviewVerdicts,
  unfinishedElsewhere,
  type PostedReview,
} from '@porcelain/client/comments/rules';
import { Button } from '@/components/ui/button';
import { PendingButton } from '@/shared/views/pending-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { PendingButton } from '@/shared/views/pending-button';
import { PendingSpinner } from '@/shared/views/state-notice';
import { copyText } from '@/shared/workspace/copy';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import {
  usePostReview,
  useReviewForm,
  useReviewPreview,
  type ReviewPreview,
} from '../commands/comments';
import { useComments, type CommentOwner } from '../queries/comments';
import { useUnfinishedComments } from '../store';
import { DraftCard, UnfinishedCard } from './comment-thread';

const COMMAND = 'porcelain comments';

type Step = 'list' | 'publish' | 'review';

function focusOnArrival(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

function StepTitle({
  arrived,
  ...props
}: ComponentProps<typeof DialogTitle> & { arrived: boolean }) {
  return (
    <DialogTitle
      ref={arrived ? focusOnArrival : undefined}
      tabIndex={-1}
      {...props}
    />
  );
}

function OutputRow({
  title,
  detail,
  action,
}: {
  title: string;
  detail: ReactNode;
  action: ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 border-t px-4 py-3 first:border-t-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-ui font-medium">{title}</span>
        <span className="text-caption text-muted-foreground">{detail}</span>
      </div>
      <span className="shrink-0">{action}</span>
    </li>
  );
}

function ReviewComment({
  location,
  code = true,
  note,
  value,
  onChange,
}: {
  location: string;
  code?: boolean;
  note?: string | undefined;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <li className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-2 text-caption">
        <TruncatedText
          className={cn('min-w-0 text-foreground-2', code && 'font-mono')}
          text={location}
        />
        {note && <span className="shrink-0 text-muted-foreground">{note}</span>}
      </span>
      <Textarea
        value={value}
        aria-label={`Comment on ${location}`}
        className="min-h-10"
        onChange={(event) => onChange(event.target.value)}
      />
    </li>
  );
}

function ReviewStep({
  arrived,
  owner,
  preview,
  onBack,
  onPosted,
}: {
  arrived: boolean;
  owner: CommentOwner;
  preview: ReviewPreview;
  onBack: () => void;
  onPosted: (posted: PostedReview) => void;
}) {
  const review = useReviewForm(owner, preview);
  const { failure, waiting, post } = usePostReview(owner, (url) =>
    onPosted(postedReview(preview, review.verdict, url)),
  );
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const verdicts = reviewVerdicts(preview);
  const comments = preview.inline.length + preview.general.length;
  return (
    <>
      <DialogHeader>
        <StepTitle arrived={arrived}>
          Review on #{preview.pullRequest.number}: {preview.pullRequest.title}
        </StepTitle>
        {comments > 0 && (
          <DialogDescription>
            These drafts will be posted as one review if they are still open.
          </DialogDescription>
        )}
      </DialogHeader>
      {verdicts.length > 1 && (
        <Tabs
          value={review.verdict}
          onValueChange={(value) => {
            const chosen = verdicts.find((entry) => entry.verdict === value);
            if (chosen) review.setVerdict(chosen.verdict);
          }}
        >
          <TabsList aria-label="Review" className="w-full">
            {verdicts.map((entry) => (
              <TabsTrigger
                key={entry.verdict}
                value={entry.verdict}
                className="flex-1"
                disabled={waiting || entry.disabled}
              >
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      <p className="text-caption text-muted-foreground">{review.note}</p>
      <div className="-mx-1 flex max-h-[60vh] flex-col gap-4 overflow-auto px-1">
        <label className="flex flex-col gap-1.5">
          <span className="text-caption text-muted-foreground">Summary</span>
          <Textarea
            value={review.summary}
            placeholder={
              review.verdict === 'request-changes' && comments === 0
                ? 'What should change?'
                : 'Optional'
            }
            className="min-h-10"
            onChange={(event) => review.setSummary(event.target.value)}
          />
        </label>
        {preview.inline.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-caption font-medium text-muted-foreground">
              On their lines ({preview.inline.length})
            </h3>
            <ul className="flex flex-col gap-3">
              {preview.inline.map((comment) => (
                <ReviewComment
                  key={comment.id}
                  location={inlineReviewLocation(comment)}
                  value={review.body(comment.id)}
                  onChange={review.edit(comment.id)}
                />
              ))}
            </ul>
          </section>
        )}
        {preview.general.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-caption font-medium text-muted-foreground">
              In the review body ({preview.general.length})
            </h3>
            <ul className="flex flex-col gap-3">
              {preview.general.map((comment) => (
                <ReviewComment
                  key={comment.id}
                  location={comment.location}
                  code={comment.reason !== 'step' && comment.reason !== 'node'}
                  note={generalReviewNote(comment.reason)}
                  value={review.body(comment.id)}
                  onChange={review.edit(comment.id)}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
      <DialogFooter>
        {waiting && (
          <p
            role="status"
            className="mr-auto self-center text-caption text-muted-foreground"
          >
            Sending the review to GitHub…
          </p>
        )}
        {failure && (
          <p role="alert" className="mr-auto text-caption text-destructive">
            {failure.message}
          </p>
        )}
        {failure?.showPullRequest && (
          <Button
            variant="outline"
            render={
              <a
                href={preview.pullRequest.url}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            Open pull request
            <ExternalLinkIcon data-icon="inline-end" />
          </Button>
        )}
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeftIcon data-icon="inline-start" />
          Back
        </Button>
        <PendingButton
          pending={waiting}
          disabled={!review.request || Boolean(writeBlock)}
          aria-description={writeBlock}
          onClick={() => {
            if (review.request) void post(review.request);
          }}
        >
          {verdicts.find((entry) => entry.verdict === review.verdict)?.action}
        </PendingButton>
      </DialogFooter>
    </>
  );
}

function PublishStep({
  arrived,
  owner,
  count,
  markdown,
  onBack,
  onReview,
}: {
  arrived: boolean;
  owner: CommentOwner;
  count: number;
  markdown: string;
  onBack: () => void;
  onReview: (preview: ReviewPreview) => void;
}) {
  const { unavailable, waiting, read } = useReviewPreview(owner, onReview);
  const offer =
    count === 0
      ? 'Approve it or request changes. You have no draft comments.'
      : 'One review, each comment on its file and line.';
  return (
    <>
      <DialogHeader>
        <StepTitle arrived={arrived}>
          {count === 0
            ? 'Review'
            : `Publish review of ${count === 1 ? '1 comment' : `${count} comments`}`}
        </StepTitle>
      </DialogHeader>
      <ul className="flex flex-col rounded-lg border">
        <OutputRow
          title="Review on the pull request"
          detail={
            <span role="status">
              {waiting ? READING_PULL_REQUEST : (unavailable ?? offer)}
            </span>
          }
          action={
            <PendingButton
              size="sm"
              pending={waiting}
              onClick={() => void read()}
            >
              {count === 0 ? 'Continue' : 'Preview review'}
            </PendingButton>
          }
        />
        {count > 0 && (
          <>
            <OutputRow
              title="Copy for an agent"
              detail="Markdown with each file, line range and the head commit."
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(markdown, 'comments')}
                >
                  Copy Markdown
                </Button>
              }
            />
            <OutputRow
              title="From the CLI"
              detail={
                <>
                  Run{' '}
                  <code className="font-mono text-foreground">{COMMAND}</code>{' '}
                  in this worktree. Add{' '}
                  <code className="font-mono text-foreground">--json</code> for
                  JSON.
                </>
              }
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(COMMAND, 'the command')}
                >
                  Copy command
                </Button>
              }
            />
          </>
        )}
      </ul>
      <DialogFooter>
        <Button variant="ghost" className="mr-auto" onClick={onBack}>
          <ArrowLeftIcon data-icon="inline-start" />
          Comments
        </Button>
      </DialogFooter>
    </>
  );
}

function ListStep({
  arrived,
  owner,
  onPublish,
  onClose,
}: {
  arrived: boolean;
  owner: CommentOwner;
  onPublish: () => void;
  onClose: () => void;
}) {
  const { view, failed, refresh } = useComments(owner);
  const open = openComments(view);
  const posted = postedComments(view);
  const unfinished = unfinishedElsewhere(useUnfinishedComments(owner), view);
  return (
    <>
      <DialogHeader>
        <StepTitle arrived={arrived}>
          Comments{open.length > 0 ? ` (${open.length})` : ''}
        </StepTitle>
        {view && (
          <DialogDescription>
            <span className="font-mono">{view.branch || 'detached HEAD'}</span>{' '}
            at <span className="font-mono">{view.headOid.slice(0, 7)}</span>.
            Nothing is posted until you publish.
          </DialogDescription>
        )}
      </DialogHeader>
      <div className="-mx-1 flex max-h-[60vh] flex-col gap-2 overflow-auto px-1">
        {!view && !failed && <PendingSpinner label="Loading comments" />}
        {failed && (
          <p role="alert" className="text-ui">
            Comments could not be read.{' '}
            <Button variant="link" size="flush" onClick={refresh}>
              Try again
            </Button>
          </p>
        )}
        {unfinished.length > 0 && (
          <section
            aria-label="Unfinished comments"
            className="flex flex-col gap-4 pb-3"
          >
            <h3 className="text-caption font-medium text-muted-foreground">
              Unfinished ({unfinished.length})
            </h3>
            {unfinished.map((comment) => (
              <UnfinishedCard
                key={comment.id}
                owner={owner}
                comment={comment}
              />
            ))}
          </section>
        )}
        {view && open.length === 0 && unfinished.length === 0 && (
          <p className="text-ui text-muted-foreground">
            No draft comments. Add one from any diff line, file or step.
          </p>
        )}
        {open.map((comment) => (
          <DraftCard
            key={comment.id}
            owner={owner}
            comment={comment}
            onLeave={onClose}
            location={anchorLabel(comment.anchor)}
          />
        ))}
        {posted.length > 0 && (
          <details className="mt-2 text-ui">
            <summary className="cursor-default text-caption text-muted-foreground">
              Posted ({posted.length})
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              {posted.map((comment) => (
                <DraftCard
                  key={comment.id}
                  owner={owner}
                  comment={comment}
                  onLeave={onClose}
                  location={anchorLabel(comment.anchor)}
                />
              ))}
            </div>
          </details>
        )}
      </div>
      <DialogFooter>
        <Button disabled={open.length === 0} onClick={onPublish}>
          Share comments
        </Button>
      </DialogFooter>
    </>
  );
}

export function CommentsDialog({
  owner,
  open,
  onOpenChange,
  initialStep = 'list',
}: {
  owner: CommentOwner;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStep?: Exclude<Step, 'review'>;
}) {
  const [step, setStep] = useState<Step>(initialStep);
  const [preview, setPreview] = useState<ReviewPreview>();
  const [posted, setPosted] = useState<PostedReview>();
  const [arrived, setArrived] = useState(false);
  const go = (next: Step) => {
    setArrived(true);
    setStep(next);
  };
  const { view } = useComments(owner);
  const count = openComments(view).length;
  const content = () => {
    if (posted)
      return (
        <>
          <DialogHeader>
            <StepTitle arrived={arrived}>{posted.title}</StepTitle>
            {posted.detail && (
              <DialogDescription>{posted.detail}</DialogDescription>
            )}
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              render={<a href={posted.url} target="_blank" rel="noreferrer" />}
            >
              Open on GitHub
              <ExternalLinkIcon data-icon="inline-end" />
            </Button>
          </DialogFooter>
        </>
      );
    if (step === 'review' && preview)
      return (
        <ReviewStep
          arrived={arrived}
          owner={owner}
          preview={preview}
          onBack={() => go('publish')}
          onPosted={(review) => {
            setArrived(true);
            setPosted(review);
          }}
        />
      );
    if (step === 'publish')
      return (
        <PublishStep
          arrived={arrived}
          owner={owner}
          count={count}
          markdown={view?.markdown ?? ''}
          onBack={() => go('list')}
          onReview={(next) => {
            setPreview(next);
            go('review');
          }}
        />
      );
    return (
      <ListStep
        arrived={arrived}
        owner={owner}
        onPublish={() => go('publish')}
        onClose={() => {
          setStep(initialStep);
          onOpenChange(false);
        }}
      />
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setStep(initialStep);
          setPosted(undefined);
          setArrived(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[min(92vw,40rem)]">
        {content()}
      </DialogContent>
    </Dialog>
  );
}
