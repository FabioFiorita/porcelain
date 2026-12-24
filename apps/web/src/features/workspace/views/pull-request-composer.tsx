import { updatePorcelainOnComputer } from '@porcelain/client/preferences/rules';
import { useId, type ReactNode } from 'react';
import { useAtom } from '@effect/atom-react';
import { pullRequestCommentDraft } from '@porcelain/client/projects';
import {
  editPullRequestCommentDraft,
  PULL_REQUEST_COMMENT_CHARACTERS,
  pullRequestCommentBlock,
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
  const [draft, setDraft] = useAtom(
    pullRequestCommentDraft({
      environmentId: context.connection.environmentId,
      projectId,
      number,
    }),
  );
  const body = draft?.body ?? '';
  const writeBlock =
    useWorkspaceWriteBlock(context) ??
    (repository
      ? pullRequestCommentBlock(draft, repository)
      : updatePorcelainOnComputer('github-comment'));
  const { pending, failure, submit } = useCommentOnPullRequest(
    context.connection,
    projectId,
    number,
  );
  const empty = body.trim() === '';
  const send = () => {
    if (!draft?.repository || empty || writeBlock || pending) return;
    void submit(draft.repository, body);
  };
  const failed = failure !== undefined;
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
        disabled={pending}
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
            {failure}
          </p>
        )}
        {writeBlock && (
          <p className="mr-auto text-ui text-muted-foreground">{writeBlock}</p>
        )}
        {reviewAction}
        <PendingButton
          type="submit"
          size="sm"
          pending={pending}
          disabled={empty || Boolean(writeBlock)}
          aria-description={writeBlock}
        >
          Comment
        </PendingButton>
      </div>
    </form>
  );
}
