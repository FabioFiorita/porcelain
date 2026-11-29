import { updatePorcelainOnComputer } from '@porcelain/client/preferences/rules';
import { useId, useState, type ReactNode } from 'react';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  editPullRequestCommentDraft,
  PULL_REQUEST_COMMENT_CHARACTERS,
  pullRequestCommentBlock,
  pullRequestCommentFailure,
  type PullRequestCommentDraft,
} from '@porcelain/client/projects/rules';
import { Textarea } from '@/components/ui/textarea';
import { PendingButton } from '@/shared/views/pending-button';
import {
  useWorkspaceWriteBlock,
  type ConnectionContext,
} from '@/shared/workspace/connection';
import { useCommentOnPullRequest } from '../commands/pull-request-actions';

export function PullRequestComposer({
  context,
  projectId,
  number,
  repository,
  reviewAction,
}: {
  context: ConnectionContext;
  projectId: string;
  number: number;
  repository: PullRequestCommentDraft['repository'];
  reviewAction?: ReactNode;
}) {
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState<PullRequestCommentDraft>();
  const body = draft?.body ?? '';
  const writeBlock =
    useWorkspaceWriteBlock(context) ??
    (repository
      ? pullRequestCommentBlock(draft, repository)
      : updatePorcelainOnComputer('github-comment'));
  const { result, submit } = useCommentOnPullRequest(
    context.connection,
    projectId,
    number,
    () => setDraft(undefined),
  );
  const empty = body.trim() === '';
  const send = () => {
    if (!draft?.repository || empty || writeBlock || result.waiting) return;
    void submit(draft.repository, body);
  };
  const failed = AsyncResult.isFailure(result);
  return (
    <form
      aria-label="Comment on GitHub"
      className="mt-5 min-w-0 @min-3xl/pr:ml-7.5"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Comment on pull request #{number}
      </label>
      <Textarea
        id={inputId}
        value={body}
        maxLength={PULL_REQUEST_COMMENT_CHARACTERS}
        placeholder="Comment on GitHub"
        disabled={result.waiting}
        aria-invalid={failed || undefined}
        aria-describedby={failed ? errorId : undefined}
        className="min-h-18"
        onChange={(event) => {
          const body = event.currentTarget.value;
          setDraft((current) =>
            editPullRequestCommentDraft(current, repository, body),
          );
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            send();
          }
        }}
      />
      <div className="mt-2 flex min-w-0 flex-wrap items-center justify-end gap-2">
        {failed && (
          <p
            id={errorId}
            role="alert"
            className="mr-auto min-w-0 text-ui text-destructive"
          >
            {pullRequestCommentFailure(Cause.squash(result.cause))}
          </p>
        )}
        {writeBlock && (
          <p className="mr-auto text-ui text-muted-foreground">{writeBlock}</p>
        )}
        {reviewAction}
        <PendingButton
          type="submit"
          size="sm"
          pending={result.waiting}
          disabled={empty || Boolean(writeBlock)}
          aria-description={writeBlock}
        >
          Comment
        </PendingButton>
      </div>
    </form>
  );
}
