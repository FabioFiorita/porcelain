import { isTerminal } from '@porcelain/client/git-actions';
import { PendingSpinner } from '@/shared/views/state-notice';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { Cause } from 'effect';
import type { ReactNode } from 'react';
import { AsyncResult } from 'effect/reactivity';
import { useState } from 'react';
import { useGitStatus } from '@/features/changes/index';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TruncatedText } from '@/shared/views/truncated-text';
import { shortOid } from '@porcelain/client/history/rules';
import { useActionForm } from '../commands/action-form';
import { useKeptMessage } from '../commands/kept-message';
import {
  actionFormInput,
  type FormAction,
} from '@porcelain/client/git-actions/rules';
import type {
  GitAction,
  GitNotice,
  GitScope,
} from '@porcelain/client/git-actions/rules';
import { gitActionLabel } from '@porcelain/client/git-actions/rules';
import {
  changedSinceLooked,
  changedSinceLookedPaths,
  changedSinceLookedText,
  gitErrorMessage,
  receiptFailed,
  receiptWords,
  sharedStashes,
} from '@porcelain/client/git-actions/rules';
import type { GitActionStatus } from '@porcelain/client/git-actions/rules';
import { CommitForm } from './commit-form';
import { GitActionError } from './git-action-message';
import { type ConnectionContext } from '@/shared/workspace/connection';

type InspectionFormProps<Action> = {
  scope: GitScope;
  context: ConnectionContext;
  action: Action;
  status: GitActionStatus;
  onBusy: (busy: boolean) => void;
  onDone: (notice: GitNotice) => void;
  onLookAgain?: (() => Promise<void>) | undefined;
};

export function GitActionInspection({
  scope,
  context,
  entry,
  status,
  current,
  onBusy,
  onDone,
  onLookAgain,
}: {
  scope: GitScope;
  context: ConnectionContext;
  entry: GitAction;
  status: GitActionStatus;
  current: GitActionStatus;
  onBusy: (busy: boolean) => void;
  onDone: (notice: GitNotice) => void;
  onLookAgain?: (() => Promise<void>) | undefined;
}) {
  if (
    entry === 'switch' ||
    entry === 'discard' ||
    entry === 'fetch' ||
    entry === 'pull' ||
    entry === 'push'
  )
    return null;
  if (entry === 'commit' || entry === 'amend')
    return (
      <CommitActionForm
        scope={scope}
        context={context}
        action={entry}
        status={status}
        onBusy={onBusy}
        onDone={onDone}
        onLookAgain={onLookAgain}
      />
    );
  return (
    <StashActionForm
      key={entry}
      scope={scope}
      context={context}
      action={entry}
      status={status}
      current={current}
      onBusy={onBusy}
      onDone={onDone}
      onLookAgain={onLookAgain}
    />
  );
}

function CommitActionForm({
  scope,
  context,
  action,
  status,
  onBusy,
  onDone,
  onLookAgain,
}: InspectionFormProps<'commit' | 'amend'>) {
  return (
    <GitStatusInspection
      scope={scope}
      context={context}
      pending={
        <>
          <CommitInspectionHeader action={action} />
          <PendingSpinner label="Reading commit details" />
        </>
      }
    >
      {(details) => {
        const head = details.headCommit;
        if (action === 'amend' && !head)
          return (
            <>
              <CommitInspectionHeader action={action} />
              <p role="alert">
                The last commit could not be read. Close and try again.
              </p>
            </>
          );
        return (
          <CommitForm
            scope={scope}
            context={context}
            action={action}
            status={status}
            liveBranch={details.branch ?? status.branch}
            lastCommitMessage={
              head ? [head.subject, head.body].filter(Boolean).join('\n\n') : ''
            }
            {...(head ? { replacedSubject: head.subject } : {})}
            onBusy={onBusy}
            onDone={onDone}
            onLookAgain={onLookAgain}
          />
        );
      }}
    </GitStatusInspection>
  );
}

function CommitInspectionHeader({ action }: { action: 'commit' | 'amend' }) {
  return (
    <DialogHeader>
      <DialogTitle>
        {action === 'amend' ? 'Amend last commit' : 'Commit changes'}
      </DialogTitle>
      <DialogDescription>
        {action === 'amend'
          ? 'The last commit is replaced by one with this message and the files you add.'
          : 'Committed steps fold away in the review and show up in History.'}
      </DialogDescription>
    </DialogHeader>
  );
}

function StashActionForm({
  scope,
  context,
  action,
  status,
  current,
  onBusy,
  onDone,
  onLookAgain,
}: InspectionFormProps<FormAction> & { current: GitActionStatus }) {
  return (
    <GitStatusInspection
      scope={scope}
      context={context}
      pending={<PendingSpinner label="Reading the branch" />}
    >
      {(details) => (
        <ActionForm
          scope={scope}
          context={context}
          action={action}
          status={{ ...status, branch: details.branch ?? status.branch }}
          expectedStatus={status}
          current={current}
          onBusy={onBusy}
          onDone={onDone}
          onLookAgain={onLookAgain}
        />
      )}
    </GitStatusInspection>
  );
}

function GitStatusInspection({
  scope,
  context,
  pending,
  children,
}: {
  scope: GitScope;
  context: ConnectionContext;
  pending: ReactNode;
  children: (
    status: AsyncResult.AsyncResult.Success<
      ReturnType<typeof useGitStatus>['result']
    >,
  ) => ReactNode;
}) {
  const details = useGitStatus(scope, context.connection);
  if (AsyncResult.isFailure(details.result))
    return (
      <>
        <GitActionError
          text={gitErrorMessage(Cause.squash(details.result.cause))}
        />
        <Button variant="outline" onClick={details.refresh}>
          Read status again
        </Button>
      </>
    );
  if (!AsyncResult.isSuccess(details.result)) return pending;
  return children(details.result.value);
}

function ActionForm({
  scope,
  context,
  action,
  status,
  expectedStatus = status,
  current = status,
  onBusy,
  onDone,
  onLookAgain,
}: InspectionFormProps<FormAction> & {
  expectedStatus?: GitActionStatus;
  current?: GitActionStatus;
}) {
  const branch = status.branch;
  const [kept, keep] = useKeptMessage(scope, 'stash-create', context);
  const [message, setMessage] = useState(kept?.text ?? 'Porcelain review');
  const [stashOid, setStash] = useState(
    (sharedStashes(branch?.stashes)[0] ?? branch?.stashes?.[0])?.oid ?? '',
  );
  const [option, setOption] = useState(action === 'stash-create');
  const writeBlock = useWorkspaceWriteBlock(context);
  const git = useActionForm(scope, action, context, {
    expectedStatus,
    branch,
    onBusy,
    onDone: (notice) => {
      if (action === 'stash-create') keep(undefined);
      onDone(notice);
    },
    onLookAgain,
  });
  const { busy, uncertain, outcome, error } = git;
  const stale = Boolean(outcome && changedSinceLooked(outcome));
  const moved = stale ? changedSinceLookedPaths(expectedStatus, current) : [];
  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!writeBlock)
          git.onSubmit(actionFormInput(action, { message, stashOid, option }));
      }}
    >
      <fieldset
        disabled={busy || uncertain}
        className="flex min-w-0 flex-col gap-4"
      >
        {action === 'stash-create' && (
          <p className="text-xs text-muted-foreground">
            {option
              ? 'Tracked changes and new files are set aside until you pop the stash.'
              : 'Tracked changes are set aside. New files stay in the worktree.'}
          </p>
        )}
        {action === 'stash-create' && (
          <Field>
            <FieldLabel htmlFor="git-message">Message</FieldLabel>
            <Textarea
              id="git-message"
              value={message}
              onChange={(event) => {
                const text = event.target.value;
                setMessage(text);
                keep({ text, head: expectedStatus.headOid ?? null });
              }}
              required
              maxLength={git.messageLimit}
            />
          </Field>
        )}
        {(action === 'stash-apply' || action === 'stash-pop') && (
          <Field>
            <FieldLabel htmlFor="git-stash">Stash</FieldLabel>
            {branch?.stashes?.length ? (
              <Select
                items={branch.stashes.map((stash) => ({
                  value: stash.oid,
                  label: `${stash.message} (${shortOid(stash.oid)})`,
                }))}
                value={stashOid}
                onValueChange={(value) => {
                  if (value) setStash(value);
                }}
              >
                <SelectTrigger id="git-stash">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branch.stashes.map((stash) => (
                    <SelectItem key={stash.oid} value={stash.oid}>
                      <TruncatedText text={stash.message} />
                      <span className="font-mono text-muted-foreground">
                        {shortOid(stash.oid)}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id="git-stash"
                value={stashOid}
                onChange={(event) => setStash(event.target.value)}
                required
                pattern="([a-f0-9]{40}|[a-f0-9]{64})"
              />
            )}
          </Field>
        )}
        <label className="flex items-center gap-2 text-xs">
          <Checkbox
            checked={option}
            onCheckedChange={(checked) => setOption(checked === true)}
          />
          {action === 'stash-create'
            ? 'Include new files'
            : 'Restore staged changes'}
        </label>
      </fieldset>
      {stale ? (
        <p role="alert" className="text-sm">
          {outcome && moved.length === 0
            ? receiptWords(outcome)
            : changedSinceLookedText(moved)}
        </p>
      ) : (
        <ActionOutcome outcome={outcome} />
      )}
      {uncertain && !outcome && <p role="status">Outcome not yet confirmed</p>}
      {error ? <GitActionError text={gitErrorMessage(error)} /> : null}
      {stale && onLookAgain && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={busy}
          onClick={git.lookAgain}
        >
          Look again
        </Button>
      )}
      {git.operation && !busy && !(outcome && isTerminal(outcome)) && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={git.checkOutcome}
        >
          Check outcome
        </Button>
      )}
      <Button
        type="submit"
        className="self-end"
        aria-description={writeBlock}
        disabled={Boolean(writeBlock) || busy || uncertain || stale}
      >
        {busy ? 'Working…' : gitActionLabel(action)}
      </Button>
    </form>
  );
}

type FormOutcome = ReturnType<typeof useActionForm>['outcome'];

function ActionOutcome({ outcome }: { outcome: FormOutcome }) {
  if (!outcome) return null;
  if (receiptFailed(outcome) && outcome.state !== 'running')
    return <GitActionError text={receiptWords(outcome)} />;
  return (
    <p role="status" className="text-sm">
      {receiptWords(outcome)}
    </p>
  );
}
