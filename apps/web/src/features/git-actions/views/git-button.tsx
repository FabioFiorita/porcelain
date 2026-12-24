import { PendingButton, PendingContent } from '@/shared/views/pending-button';
import { PendingSpinner } from '@/shared/views/state-notice';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useElement } from '@/shared/hooks/use-element';
import { AsyncResult } from 'effect/reactivity';
import { useAtomRef } from '@effect/atom-react';
import { isTerminal, operationKey } from '@porcelain/client/git-actions';
import { Option } from 'effect';
import { ChevronDownIcon, GitBranchIcon, Undo2Icon } from 'lucide-react';
import { Fragment, useState } from 'react';
import {
  useGitStatus,
  useRefreshGitLook,
  useReviewOverview,
} from '@/features/changes/index';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { ButtonGroup } from '@/components/ui/button-group';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { notify } from '@/shared/views/notify';
import { useReviewGitSettings } from '@/features/preferences/index';
import {
  confirmedReviewGitSettings,
  reviewGitSettingsBlock,
} from '@porcelain/client/preferences/rules';
import { useGitMenu, useNetworkMenu } from '../commands/git-menu';
import type {
  GitAction,
  GitNotice,
  GitScope,
  NetworkAction,
} from '@porcelain/client/git-actions/rules';
import {
  gitActionGroups,
  gitActionLabel,
  gitActions,
} from '@porcelain/client/git-actions/rules';
import {
  isNetworkAction,
  networkLabel,
  primaryTooltip,
} from '@porcelain/client/git-actions/rules';
import {
  branchStatus,
  type GitActionStatus,
  networkActionBlocker,
  gitActionReason,
  discardedItems,
  discardedLabel,
  primaryGitAction,
  primaryText,
  shownBranch,
  statusFromChanges,
} from '@porcelain/client/git-actions/rules';
import { GitActionIcon } from './git-action-icon';
import { GitActionInspection } from './git-action-inspection';
import { BranchTracking } from '@/features/history/index';
import { branchTracking } from '@porcelain/client/history/rules';
import { GitActionError, GitActionMessage } from './git-action-message';

export function GitButton({
  scope,
  context,
}: {
  scope: GitScope;
  context: Parameters<typeof useGitMenu>[1];
}) {
  const { connection } = context;
  const { operations } = useAtomRef(connection.operations.state);
  const overview = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(scope, connection)),
  );
  const [compact, setCompact] = useState(false);
  const [measureLabel] = useState(() => (element: HTMLSpanElement | null) => {
    if (!element) return;
    const measure = () => setCompact(element.getClientRects().length === 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });
  const [detailsEnabled, setDetailsEnabled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listed = overview && primaryGitAction(statusFromChanges(overview)).kind;
  const detailsLive = detailsEnabled || listed === 'hint' || listed === 'run';
  const details = useGitStatus(scope, connection, detailsLive);
  const detailedStatus = Option.getOrUndefined(
    AsyncResult.value(details.result),
  );
  const refreshLook = useRefreshGitLook(scope, connection);
  const settings = useReviewGitSettings(connection);
  const pullStrategy = confirmedReviewGitSettings(settings)?.pullStrategy;
  const pullBlock = reviewGitSettingsBlock(settings);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [action, setAction] = useState<GitAction | null>(null);
  const menuTrigger = useElement<HTMLButtonElement>();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [openedStatus, setOpenedStatus] = useState<GitActionStatus | null>(
    null,
  );
  const writeBlock = useWorkspaceWriteBlock(context);
  const showNotice = ({ title, description, type }: GitNotice) =>
    notify({
      title,
      description:
        description === undefined ? undefined : (
          <GitActionMessage text={description} />
        ),
      type,
    });
  const menu = useGitMenu(scope, context, {
    details,
    enableDetails: () => setDetailsEnabled(true),
    pull: pullStrategy
      ? { kind: 'ready', strategy: pullStrategy }
      : {
          kind: 'blocked',
          reason:
            pullBlock ??
            'Changes & Git settings for this computer are unavailable.',
        },
    notify: showNotice,
    refreshLook,
    onLooked: setOpenedStatus,
  });
  const network = useNetworkMenu({ connection, scope }, detailsLive, {
    failed: () => setShown(true),
    succeeded: showNotice,
  });
  const startNetwork = (action: NetworkAction) => {
    setShown(true);
    network.run(action);
  };
  if (overview === null || overview === undefined)
    return (
      <span aria-hidden="true" className="invisible flex shrink-0">
        <span
          className={cn(
            buttonVariants({ variant: 'outline' }),
            'rounded-r-none @max-lg/pane:w-7 @max-lg/pane:px-0',
          )}
        >
          <GitActionIcon action="commit" className="size-3.5" />
          <span className="hidden @min-lg/pane:inline">Commit</span>
        </span>
        <span
          className={cn(
            buttonVariants({ variant: 'outline', size: 'icon' }),
            'rounded-l-none border-l-0',
          )}
        />
      </span>
    );
  const status = {
    ...statusFromChanges(overview),
    branch: shownBranch(
      overview.branch,
      detailsLive ? detailedStatus?.branch : undefined,
    ),
  };
  const selected = gitActions.find((candidate) => candidate.id === action);
  const primary = primaryGitAction(status);
  const primaryBlocked =
    primary.kind === 'run' && primary.action === 'pull' && !pullStrategy;
  const primaryTip =
    writeBlock ??
    (primaryBlocked && pullBlock ? pullBlock : primaryTooltip(primary, status));
  const text = primaryText(primary, status);
  const named =
    primary.kind === 'run' && primary.label !== gitActionLabel(primary.action);
  const branch = branchStatus(status);
  const tipRepeatsText = !network.running && !writeBlock && !primaryBlocked;
  const discarded = discardedItems(branch);
  const running = network.running;
  const result = network.result?.type === 'error' ? network.result : null;
  const progressShown = shown && (Boolean(running) || Boolean(result));
  const reading = detailsLive && AsyncResult.isInitial(details.result);
  const shownGroups = reading ? gitActionGroups.slice(0, 1) : gitActionGroups;

  const choose = (next: GitAction) => {
    if (writeBlock) return;
    if (isNetworkAction(next)) {
      startNetwork(next);
      return;
    }
    setOpener(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    setOpenedStatus(status);
    setAction(next);
  };

  return (
    <>
      <ButtonGroup aria-label="Git controls" className="shrink-0">
        <Tooltip disabled={named && tipRepeatsText}>
          <Popover open={progressShown} onOpenChange={setShown}>
            <TooltipTrigger
              render={
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      size={compact ? 'icon' : 'default'}
                      aria-label={
                        running
                          ? `${networkLabel(running.action)} in progress: show progress`
                          : primary.label
                      }
                      disabled={
                        (running === null || running === undefined) &&
                        (primary.kind === 'hint' ||
                          primaryBlocked ||
                          Boolean(writeBlock))
                      }
                      aria-busy={Boolean(running)}
                      aria-description={writeBlock}
                      focusableWhenDisabled
                      className="aria-disabled:cursor-default"
                      onClick={() => {
                        if (running || progressShown || writeBlock) return;
                        if (primary.kind === 'commit') choose('commit');
                        else if (primary.kind === 'stash')
                          choose('stash-apply');
                        else if (primary.kind === 'run')
                          startNetwork(primary.action);
                      }}
                    />
                  }
                />
              }
            >
              <PendingContent pending={Boolean(running)}>
                <GitActionIcon
                  action={primaryIcon(primary)}
                  className={cn(
                    'size-3.5',
                    named && 'hidden @min-lg/pane:block',
                  )}
                />
              </PendingContent>
              <span
                ref={measureLabel}
                aria-hidden="true"
                className={cn(
                  named ? 'flex max-w-34 @min-lg/pane:max-w-64' : 'hidden',
                  '@min-lg/pane:inline-flex',
                )}
              >
                {running ? (
                  `${networkLabel(running.action)}…`
                ) : (
                  <TruncatedText text={text} cut={{ keep: text.slice(-12) }} />
                )}
              </span>
            </TooltipTrigger>
            <PopoverContent align="end" className="w-80">
              {result && !running ? (
                <PopoverHeader>
                  <PopoverTitle>{result.title}</PopoverTitle>
                  {result.description !== undefined && (
                    <GitActionError text={result.description} />
                  )}
                </PopoverHeader>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <PopoverTitle>
                    {running
                      ? `${networkLabel(running.action)}…`
                      : 'Git action…'}
                  </PopoverTitle>
                  <ol className="flex flex-col gap-0.5 font-mono text-2xs leading-4">
                    {running?.operation?.receipt?.progress.length ? (
                      running.operation.receipt.progress
                        .slice(-4)
                        .map((line) => (
                          <TruncatedText
                            key={line}
                            render={<li />}
                            text={line}
                          />
                        ))
                    ) : (
                      <li className="text-muted-foreground">
                        Waiting for Git…
                      </li>
                    )}
                  </ol>
                  {running && result?.description && (
                    <GitActionError text={result.description} />
                  )}
                  {running && (
                    <PendingButton
                      variant="outline"
                      className="self-start"
                      pending={running.checking}
                      onClick={network.checkOutcome}
                    >
                      Check outcome
                    </PendingButton>
                  )}
                </div>
              )}
            </PopoverContent>
          </Popover>
          <TooltipContent role="tooltip" className="break-all">
            {running
              ? `${networkLabel(running.action)} in progress: show progress`
              : primaryTip}
          </TooltipContent>
        </Tooltip>
        <DropdownMenu
          open={menuOpen}
          onOpenChange={(open) => {
            setMenuOpen(open);
            if (open) setDetailsEnabled(true);
          }}
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  render={
                    <Button
                      onPointerEnter={() => setDetailsEnabled(true)}
                      ref={(element) => menuTrigger.attach(element)}
                      variant="outline"
                      size="icon"
                      aria-label="Git actions"
                      disabled={
                        Boolean(writeBlock) ||
                        (running !== null && running !== undefined)
                      }
                      aria-description={writeBlock}
                    />
                  }
                />
              }
            >
              <ChevronDownIcon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent role="tooltip" className="break-all">
              {writeBlock ?? 'Git actions'}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-76" aria-busy={reading}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {branch ? (
                  <BranchTracking tracking={branchTracking(branch, null)} />
                ) : (
                  <span className="flex items-center gap-2">
                    <GitBranchIcon className="size-3.5 shrink-0" />
                    Git actions
                  </span>
                )}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {shownGroups.map((group, index) => (
              <Fragment key={group.id}>
                <DropdownMenuGroup>
                  {group.actions.map((candidate) => {
                    const pending = operations.get(
                      operationKey(scope, candidate.id),
                    );
                    const recoveringStash =
                      candidate.id.startsWith('stash-') &&
                      pending &&
                      (!pending.receipt || !isTerminal(pending.receipt));
                    const shared = isNetworkAction(candidate.id)
                      ? network.actions?.[candidate.id]
                      : undefined;
                    const local = recoveringStash
                      ? null
                      : networkActionBlocker(candidate.id, status, pullBlock);
                    const blocker = shared ? shared.blocker : local;
                    const reason =
                      writeBlock ??
                      (blocker
                        ? undefined
                        : gitActionReason(candidate.id, status));
                    return (
                      <Tooltip key={candidate.id}>
                        <TooltipTrigger
                          render={
                            <DropdownMenuItem
                              className="data-disabled:pointer-events-auto"
                              disabled={
                                Boolean(writeBlock) ||
                                Boolean(shared?.pending) ||
                                (blocker !== null && blocker !== undefined)
                              }
                              aria-description={writeBlock}
                              onSelect={() => choose(candidate.id)}
                            />
                          }
                        >
                          <GitActionIcon action={candidate.id} />
                          <span className="flex min-w-0 flex-col">
                            <TruncatedText
                              text={shared?.label ?? candidate.label}
                            />
                            {(recoveringStash || blocker) && (
                              <span className="text-xs whitespace-normal text-muted-foreground">
                                {recoveringStash
                                  ? 'Check the previous outcome.'
                                  : blocker}
                              </span>
                            )}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {candidate.description}
                          {reason && ` ${reason}`}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </DropdownMenuGroup>
                {(reading || index < shownGroups.length - 1) && (
                  <DropdownMenuSeparator />
                )}
              </Fragment>
            ))}
            {reading && (
              <PendingSpinner
                label="Reading Git status"
                className="mx-2 my-1"
              />
            )}
            {!reading && discarded.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Discarded</DropdownMenuLabel>
                  {discarded.map((item) => {
                    const label = `Restore discarded ${discardedLabel(item)}`;
                    return (
                      <Tooltip key={item.oid}>
                        <TooltipTrigger
                          render={
                            <DropdownMenuItem
                              onSelect={() => {
                                setMenuOpen(false);
                                menu.restoreDiscarded(item);
                              }}
                            />
                          }
                        >
                          <Undo2Icon />
                          <TruncatedText className="min-w-0" text={label} />
                        </TooltipTrigger>
                        <TooltipContent>
                          {label}. Kept until you restore it.
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </DropdownMenuGroup>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>

      {action !== null && action !== undefined ? (
        <Dialog
          open
          closeOnOutsidePress={false}
          onOpenChange={(open) => {
            if (!open && !busy) setAction(null);
          }}
        >
          <DialogContent
            finalFocus={() =>
              opener?.isConnected ? opener : menuTrigger.element
            }
            aria-busy={busy}
            className="max-h-[min(90svh,48rem)] overflow-y-auto sm:max-w-2xl"
          >
            {selected?.id !== 'commit' && selected?.id !== 'amend' && (
              <DialogHeader>
                <DialogTitle>{selected?.label ?? 'Git action'}</DialogTitle>
                {selected?.id !== 'stash-create' && (
                  <DialogDescription>
                    {stashDescription(selected?.id)}
                  </DialogDescription>
                )}
              </DialogHeader>
            )}
            <GitActionInspection
              scope={scope}
              context={context}
              entry={action}
              status={openedStatus ?? status}
              current={status}
              onBusy={setBusy}
              onDone={(notice) => {
                setAction(null);
                showNotice(notice);
              }}
              onLookAgain={menu.lookAgain}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

function primaryIcon(primary: ReturnType<typeof primaryGitAction>): GitAction {
  if (primary.kind === 'run') return primary.action;
  if (primary.kind === 'stash') return 'stash-apply';
  return 'commit';
}

function stashDescription(action: GitAction | undefined) {
  if (action === 'stash-pop')
    return 'Its changes come back into the working tree and the stash is dropped.';
  if (action === 'stash-apply')
    return 'Its changes come back into the working tree and the stash is kept.';
  return 'Every change, new files included, is set aside until you pop the stash.';
}
