import { PendingButton } from '@/shared/views/pending-button';
import { PendingSpinner } from '@/shared/views/state-notice';
import { useState } from 'react';
import { archivePullRequestDialog } from '../overlays';
import {
  useWorkspaceWriteBlock,
  type ConnectionContext,
} from '@/shared/workspace/connection';
import {
  confirmedReviewGitSettings,
  reviewGitSettingsBlock,
} from '@porcelain/client/preferences/rules';
import {
  archiveOptions,
  type PullRepository,
} from '@porcelain/client/projects/rules';
import { useReviewGitSettings } from '@/features/preferences';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useArchivePullRequest } from '../commands/archive-pull-request';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Field, FieldLabel } from '@/components/ui/field';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { createId } from '@/shared/lib/id';
export function ArchivePullRequest({
  context,
  projectId,
  number,
  repository,
}: {
  context: ConnectionContext;
  projectId: string;
  number: number;
  repository: PullRepository;
}) {
  const { connection } = context;
  const writeBlock = useWorkspaceWriteBlock(context);
  const view = useReviewGitSettings(connection);
  const settings = confirmedReviewGitSettings(view);
  const block =
    writeBlock ??
    (view.kind === 'reading' ? undefined : reviewGitSettingsBlock(view));
  const { submit } = useArchivePullRequest(connection, projectId, number);
  const open = () => {
    if (!settings || writeBlock || !repository) return;
    const options = archiveOptions(settings);
    void archivePullRequestDialog.open({
      payload: {
        context,
        projectId,
        number,
        options,
        requestId: createId(),
      },
    });
    void submit({ cleanup: options, repository });
  };
  const button = (
    <Button
      variant="outline"
      size="sm"
      disabled={!repository || !settings || Boolean(writeBlock)}
      aria-description={writeBlock}
      focusableWhenDisabled
      onClick={open}
    >
      Archive
    </Button>
  );
  if ((settings && !writeBlock) || !block) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{block}</TooltipContent>
    </Tooltip>
  );
}

export function ArchivePullRequestDialog() {
  return (
    <AlertDialog controller={archivePullRequestDialog}>
      {(payload) =>
        payload && (
          <ArchivePullRequestContent key={payload.requestId} {...payload} />
        )
      }
    </AlertDialog>
  );
}

function ArchivePullRequestContent({
  context,
  projectId,
  number,
  options,
}: {
  context: ConnectionContext;
  projectId: string;
  number: number;
  options: ReturnType<typeof archiveOptions>;
}) {
  const writeBlock = useWorkspaceWriteBlock(context);
  const { archive, submit } = useArchivePullRequest(
    context.connection,
    projectId,
    number,
    () => archivePullRequestDialog.close(),
  );
  const [discardChanges, setDiscardChanges] = useState(false);
  const { plan, repository } = archive;
  const [confirmed, setConfirmed] = useState(false);
  const archiving = archive.pending && confirmed;
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Archive pull request?</AlertDialogTitle>
        <AlertDialogDescription className="whitespace-pre-wrap [overflow-wrap:anywhere]">
          {archive.description ?? (
            <PendingSpinner label="Checking the worktree and branches" />
          )}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {archive.failure ? (
        <p role="alert" className="text-ui text-destructive">
          {archive.failure}
        </p>
      ) : null}
      {archive.risky ? (
        <Field orientation="horizontal">
          <Switch
            checked={discardChanges}
            onCheckedChange={setDiscardChanges}
            id="archive-discard-changes"
          />
          <FieldLabel htmlFor="archive-discard-changes">
            I understand the risk of losing changes and commits
          </FieldLabel>
        </Field>
      ) : null}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={archiving}>Cancel</AlertDialogCancel>
        <PendingButton
          pending={archiving}
          variant="destructive"
          disabled={
            Boolean(writeBlock) ||
            archive.pending ||
            !plan ||
            (archive.risky && !discardChanges)
          }
          aria-description={writeBlock}
          onClick={() => {
            if (plan && repository && !writeBlock) {
              setConfirmed(true);
              void submit({
                cleanup: options,
                repository,
                confirmation: { plan, discardChanges },
              });
            }
          }}
        >
          Archive pull request
        </PendingButton>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
