import { Fragment, useState, type ReactNode } from 'react';
import { Keyboard } from 'react-native';
import {
  anchorLabel,
  draftCountLabel,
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
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Empty } from '../../../components/ui/empty';
import { ErrorState } from '../../../components/ui/error-state';
import { Field } from '../../../components/ui/field';
import { Icon } from '../../../components/ui/icon';
import { Input } from '../../../components/ui/input';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { Sheet } from '../../../components/ui/sheet';
import { Spinner } from '../../../components/ui/spinner';
import { Text } from '../../../components/ui/text';
import { useStayWhileSending } from '../../../components/ui/leave-guard';
import { usePreviewLink } from '../../../shared/adapters/preview-link';
import { useWritesBlocked } from '../../access';
import { WorkspaceGate, type Workspace } from '../../projects/index';
import {
  useCopyComments,
  usePostReview,
  useReviewForm,
  useReviewPreview,
  useShareComments,
  type ReviewPreview,
} from '../commands/comments';
import { useComments, useUnfinishedComments } from '../queries/comments';
import { CommentForm } from './comment-sheet';
import { DraftComments } from './draft-comments';

export function PublishCommentsSheet({
  workspace,
}: {
  workspace: string | undefined;
}) {
  return (
    <Sheet title="Publish review">
      <WorkspaceGate
        frame="pane"
        expectedWorkspace={workspace ?? ''}
        changed={<Empty title="Another worktree is selected now." />}
      >
        {(selected) => <Publish workspace={selected} />}
      </WorkspaceGate>
    </Sheet>
  );
}

function Publish({ workspace }: { workspace: Workspace }) {
  const [preview, setPreview] = useState<ReviewPreview>();
  const [posted, setPosted] = useState<PostedReview>();
  if (posted) return <Posted review={posted} />;
  if (preview)
    return (
      <ReviewStep
        workspace={workspace}
        preview={preview}
        onBack={() => setPreview(undefined)}
        onPosted={setPosted}
      />
    );
  return <Drafts workspace={workspace} onReview={setPreview} />;
}

function Posted({ review }: { review: PostedReview }) {
  const link = usePreviewLink();
  return (
    <>
      <Text weight="semibold" accessibilityRole="header">
        {review.title}
      </Text>
      {review.detail ? <Text tone="muted">{review.detail}</Text> : null}
      <Button
        label="Open on GitHub"
        variant="tonal"
        onPress={() => link.open(review.url)}
      />
      {link.error ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {link.error}
        </Text>
      ) : null}
    </>
  );
}

function Way({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action: ReactNode;
}) {
  return (
    <Box gap={2} padding={4}>
      <Text weight="medium">{title}</Text>
      <Text variant="secondary" tone="muted">
        {detail}
      </Text>
      {action}
    </Box>
  );
}

function Drafts({
  workspace,
  onReview,
}: {
  workspace: Workspace;
  onReview: (preview: ReviewPreview) => void;
}) {
  const { view, failed, waiting, refresh } = useComments(workspace);
  const review = useReviewPreview(workspace);
  const copy = useCopyComments();
  const share = useShareComments();
  const unfinished = useUnfinishedComments(workspace);
  const [editing, setEditing] = useState<ReadonlySet<string>>(
    () => new Set(unfinished.flatMap(({ commentId }) => commentId ?? [])),
  );
  if (!view)
    return failed ? (
      <ErrorState
        message="Comments could not be read."
        retry={{ label: 'Try again', onPress: refresh, pending: waiting }}
      />
    ) : (
      <Spinner />
    );
  const open = openComments(view);
  const posted = postedComments(view).length;
  const elsewhere = unfinishedElsewhere(unfinished, view);
  return (
    <>
      <Text variant="secondary" tone="muted">
        {open.length > 0 ? `${draftCountLabel(open.length)} on ` : 'On '}
        <Text variant="mono" tone="muted">
          {view.branch || 'detached HEAD'}
        </Text>{' '}
        at{' '}
        <Text variant="mono" tone="muted">
          {view.headOid.slice(0, 7)}
        </Text>
        . Nothing is posted until you publish.
      </Text>
      {elsewhere.length > 0 ? (
        <Text variant="caption" tone="muted" accessibilityRole="header">
          Unfinished · {elsewhere.length}
        </Text>
      ) : null}
      {elsewhere.map(({ id, anchor }) => (
        <Box key={id} gap={2}>
          <Text variant="caption" tone="muted">
            {anchorLabel(anchor)}
          </Text>
          <CommentForm
            workspace={workspace}
            anchor={anchor}
            id={id}
            onClose={() => undefined}
          />
        </Box>
      ))}
      {open.length === 0 ? (
        <Text tone="muted">
          No draft comments. Add one on a step, a file or its lines.
        </Text>
      ) : (
        open.map((comment) =>
          editing.has(comment.id) ? (
            <CommentForm
              key={comment.id}
              workspace={workspace}
              anchor={comment.anchor}
              comment={comment}
              onClose={() =>
                setEditing(
                  (current) =>
                    new Set([...current].filter((id) => id !== comment.id)),
                )
              }
            />
          ) : (
            <DraftComments
              key={comment.id}
              workspace={workspace}
              drafts={[comment]}
              locations={(draft) => anchorLabel(draft.anchor)}
              onEdit={(draft) =>
                setEditing((current) => new Set([...current, draft.id]))
              }
            />
          ),
        )
      )}
      {posted > 0 ? (
        <Text variant="caption" tone="muted">
          {posted === 1 ? '1 comment posted' : `${posted} comments posted`}
        </Text>
      ) : null}
      <Card>
        <Way
          title="Review on the pull request"
          detail={
            review.pending
              ? READING_PULL_REQUEST
              : (review.unavailable ??
                (open.length === 0
                  ? 'Approve it or request changes.'
                  : 'One review, each comment on its file and line.'))
          }
          action={
            <Button
              label={open.length === 0 ? 'Continue' : 'Preview review'}
              size="sm"
              pending={review.pending}
              onPress={() =>
                void review.read().then((next) => {
                  if (next) onReview(next);
                })
              }
            />
          }
        />
        {open.length > 0 ? (
          <>
            <Separator />
            <Way
              title="Send to an agent"
              detail={
                copy.failure ??
                share.failure ??
                'Markdown with each file, line range and the head commit.'
              }
              action={
                <Box className="flex-row flex-wrap" gap={2}>
                  <Button
                    label="Copy Markdown"
                    size="sm"
                    variant="tonal"
                    onPress={() => copy.copy(view.markdown)}
                  />
                  <Button
                    label="Share"
                    size="sm"
                    variant="tonal"
                    onPress={() => share.share(view.markdown)}
                  />
                </Box>
              }
            />
          </>
        ) : null}
      </Card>
    </>
  );
}

function ReviewComment({
  location,
  note,
  value,
  onChange,
}: {
  location: string;
  note: string | undefined;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <Field label={note ? `${location} · ${note}` : location}>
      <Input
        multiline
        value={value}
        accessibilityLabel={`Comment on ${location}`}
        onChangeText={onChange}
      />
    </Field>
  );
}

function ReviewStep({
  workspace,
  preview,
  onBack,
  onPosted,
}: {
  workspace: Workspace;
  preview: ReviewPreview;
  onBack: () => void;
  onPosted: (posted: PostedReview) => void;
}) {
  const post = usePostReview(workspace);
  const link = usePreviewLink();
  const blocked = useWritesBlocked(workspace.connection.environmentId);
  const review = useReviewForm(workspace, preview);
  const { verdict, setVerdict } = review;
  const verdicts = reviewVerdicts(preview);
  const comments = preview.inline.length + preview.general.length;
  useStayWhileSending(post.pending);
  return (
    <>
      <Text weight="semibold" accessibilityRole="header">
        Review on #{preview.pullRequest.number} · {preview.pullRequest.title}
      </Text>
      {comments > 0 ? (
        <Text variant="secondary" tone="muted">
          These drafts will be posted as one review if they are still open.
        </Text>
      ) : null}
      {verdicts.length > 1 ? (
        <Card>
          {verdicts.map((entry, index) => (
            <Fragment key={entry.verdict}>
              {index > 0 ? <Separator /> : null}
              <Item
                size="compact"
                title={entry.label}
                selected={entry.verdict === verdict}
                selectionTone="neutral"
                trailing={
                  entry.verdict === verdict ? (
                    <Icon name="check" tone="brand" size="small" />
                  ) : undefined
                }
                accessibilityLabel={`Review: ${entry.label}${entry.verdict === verdict ? ', selected' : ''}`}
                disabled={entry.disabled || post.pending}
                onPress={() => setVerdict(entry.verdict)}
              />
            </Fragment>
          ))}
        </Card>
      ) : null}
      <Text variant="secondary" tone="muted">
        {review.note}
      </Text>
      <Field label="Summary">
        <Input
          multiline
          value={review.summary}
          placeholder="Optional"
          accessibilityLabel="Summary"
          onChangeText={review.setSummary}
        />
      </Field>
      {preview.inline.length > 0 ? (
        <Text variant="caption" tone="muted" accessibilityRole="header">
          On their lines · {preview.inline.length}
        </Text>
      ) : null}
      {preview.inline.map((comment) => (
        <ReviewComment
          key={comment.id}
          location={inlineReviewLocation(comment)}
          note={undefined}
          value={review.body(comment.id)}
          onChange={review.edit(comment.id)}
        />
      ))}
      {preview.general.length > 0 ? (
        <Text variant="caption" tone="muted" accessibilityRole="header">
          In the review body · {preview.general.length}
        </Text>
      ) : null}
      {preview.general.map((comment) => (
        <ReviewComment
          key={comment.id}
          location={comment.location}
          note={generalReviewNote(comment.reason)}
          value={review.body(comment.id)}
          onChange={review.edit(comment.id)}
        />
      ))}
      {post.failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {post.failure.message}
        </Text>
      ) : null}
      {post.failure?.showPullRequest ? (
        <>
          <Button
            label="Open pull request"
            variant="tonal"
            onPress={() => link.open(preview.pullRequest.url)}
          />
          {link.error ? (
            <Text
              variant="caption"
              tone="destructive"
              accessibilityRole="alert"
            >
              {link.error}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button
        label={
          verdicts.find((entry) => entry.verdict === verdict)?.action ??
          'Post review'
        }
        pending={post.pending}
        disabled={!review.request || blocked}
        onPress={() => {
          if (!review.request) return;
          Keyboard.dismiss();
          void post.run(review.request).then((answer) => {
            if (answer) onPosted(postedReview(preview, verdict, answer.url));
          });
        }}
      />
      {review.edited ? (
        <Button
          label="Discard my changes"
          variant="plain"
          disabled={post.pending}
          onPress={review.discard}
        />
      ) : null}
      <Button label="Back" variant="plain" onPress={onBack} />
    </>
  );
}
