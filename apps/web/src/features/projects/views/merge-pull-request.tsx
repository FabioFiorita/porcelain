import { useId, useState } from 'react';
import {
  mergeButtonReason,
  pullRequestMergeBlock,
  pullRequestMergeMethods,
  type PullRequestMergeMethod,
  type PullRequestMergeReview,
  type PullRequestRead,
} from '@porcelain/client/projects/rules';
import { shortOid } from '@porcelain/client/history/rules';
import {
  useWorkspaceWriteBlock,
  type ConnectionContext,
} from '@/shared/workspace/connection';
import { PendingButton } from '@/shared/views/pending-button';
import { LockIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/shared/lib/utils';
import { createId } from '@/shared/lib/id';
import { mergePullRequestDialog } from '../overlays';
import { useMergePullRequest } from '../commands/merge-pull-request';

type PullRequest = Extract<
  PullRequestRead,
  { kind: 'available' }
>['pullRequest'];

export function MergePullRequest({
  context,
  projectId,
  pull,
  review,
  label = 'Merge',
  showBlock = true,
  reason,
  className,
  variant = 'default',
}: {
  context: ConnectionContext;
  projectId: string;
  pull: PullRequest;
  review?: PullRequestMergeReview | undefined;
  label?: string;
  showBlock?: boolean;
  reason?: string | undefined;
  className?: string;
  variant?: 'default' | 'outline';
}) {
  const reasonId = useId();
  const writeBlock = useWorkspaceWriteBlock(context);
  const block =
    writeBlock ??
    (!pull.repository
      ? 'Update the connected computer and reopen the pull request before merging.'
      : mergeButtonReason(pullRequestMergeBlock(pull, review), reason));
  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5',
        className,
      )}
    >
      <Button
        size="sm"
        variant={variant}
        disabled={block !== undefined}
        focusableWhenDisabled
        aria-describedby={block ? reasonId : undefined}
        onClick={() =>
          pull.repository &&
          void mergePullRequestDialog.open({
            payload: {
              context,
              projectId,
              number: pull.number,
              confirmed: { repository: pull.repository, headSha: pull.headSha },
              headBranch: pull.headBranch,
              baseBranch: pull.baseBranch,
              methods: pullRequestMergeMethods(pull).map(
                ({ method }) => method,
              ),
              requestId: createId(),
            },
          })
        }
      >
        {block !== undefined && <LockIcon aria-hidden />}
        {label}
      </Button>
      {block && (
        <p
          id={reasonId}
          className={cn(
            'min-w-0 text-ui leading-4.5 text-muted-foreground',
            !showBlock && 'sr-only',
          )}
        >
          {block}
        </p>
      )}
    </div>
  );
}

export function MergePullRequestDialog() {
  return (
    <AlertDialog controller={mergePullRequestDialog}>
      {(payload) =>
        payload && <MergeContent key={payload.requestId} {...payload} />
      }
    </AlertDialog>
  );
}

function MergeContent({
  context,
  projectId,
  number,
  confirmed,
  headBranch,
  baseBranch,
  methods,
}: {
  context: ConnectionContext;
  projectId: string;
  number: number;
  confirmed: {
    repository: NonNullable<PullRequest['repository']>;
    headSha: string;
  };
  headBranch: string;
  baseBranch: string;
  methods: readonly PullRequestMergeMethod[];
}) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const options = pullRequestMergeMethods({ mergeMethods: methods });
  const [method, setMethod] = useState(options[0]?.method);
  const { pending, failure, submit } = useMergePullRequest(
    context.connection,
    projectId,
    number,
    () => mergePullRequestDialog.close(),
  );
  const chosen = options.find((option) => option.method === method);
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Merge pull request #{number}?</AlertDialogTitle>
        <AlertDialogDescription className="[overflow-wrap:anywhere]">
          {headBranch} at {shortOid(confirmed.headSha)} goes into {baseBranch}{' '}
          on GitHub. A merge cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {options.length > 1 && (
        <div className="grid gap-1.5">
          <Label htmlFor="merge-method">Method</Label>
          <Select
            value={method ?? null}
            disabled={pending}
            onValueChange={setMethod}
          >
            <SelectTrigger
              id="merge-method"
              aria-label="Merge method"
              className="w-full"
            >
              <SelectValue>{chosen?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.method} value={option.method}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {failure && (
        <p role="alert" className="text-ui text-destructive">
          {failure}
        </p>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <PendingButton
          pending={pending}
          disabled={Boolean(writeBlock) || pending || !chosen}
          aria-description={writeBlock}
          onClick={() => {
            if (chosen && !writeBlock)
              void submit({ method: chosen.method, confirmed });
          }}
        >
          {chosen?.label ?? 'Merge'}
        </PendingButton>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
