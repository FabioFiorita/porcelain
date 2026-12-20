import type { ReactNode, Ref } from 'react';
import { GitMergeIcon, HouseIcon } from 'lucide-react';
import { compactRelativeTime } from '@porcelain/client/history/rules';
import {
  navigatorBranchParts,
  navigatorCardChangesLabel,
  navigatorChecksLabel,
  navigatorEntryLabel,
  navigatorRowTitle,
  navigatorRowTrailing,
  type NavigatorEntry,
  type NavigatorRowComputer,
} from '@porcelain/client/projects/rules';
import { EnvironmentGlyph } from '@/features/access/index';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { Button } from '@/components/ui/button';
import { SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/shared/lib/utils';
import { NavigatorRowMenu } from './navigator-row-menu';

type Props = {
  entry: NavigatorEntry;
  active: boolean;
  project?: { actions: ReactNode; identity: string } | undefined;
  computer: NavigatorRowComputer | undefined;
  showEnvironment: boolean;
  unavailable: boolean;
  attach: Ref<HTMLButtonElement> | undefined;
  context: ConnectionContext;
  onOpen: () => void;
  onOpenPullRequest: () => void;
  onRetryChanges: () => void;
};

const quiet =
  'text-2xs leading-5 font-normal text-muted-foreground tabular-nums';
export const summaryReveal =
  'not-pointer-fine:mr-6 pointer-fine:group-hover/heading:invisible pointer-fine:group-focus-within/heading:invisible pointer-fine:group-has-[[aria-haspopup=menu][aria-expanded=true]]/heading:invisible';

function ChangesColumn({
  changes,
  className,
}: {
  changes: number | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        'flex w-8 shrink-0 items-center justify-end gap-1 pr-1.5',
        quiet,
        className,
      )}
    >
      {changes !== undefined && changes > 0 && (
        <>
          <span aria-hidden="true" className="size-1.25 rounded-full bg-warn" />
          {changes}
        </>
      )}
    </span>
  );
}

function ComputerMark({
  computer,
  clip,
}: {
  computer: NavigatorRowComputer;
  clip: (value: string, className?: string) => ReactNode;
}) {
  return computer.kind === 'name' ? (
    <span aria-hidden="true" className="flex max-w-2/5 min-w-0 shrink-0">
      {clip(computer.name, quiet)}
    </span>
  ) : (
    <EnvironmentGlyph
      aria-hidden="true"
      icon={computer.icon}
      className="size-3 shrink-0 text-muted-foreground"
    />
  );
}

export function NavigatorWorktreeRow({
  entry,
  active,
  project,
  computer,
  showEnvironment,
  unavailable,
  attach,
  context,
  onOpen,
  onOpenPullRequest,
  onRetryChanges,
}: Props) {
  const review =
    entry.pullRequest.state === 'available' ? entry.pullRequest : undefined;
  const title = navigatorRowTitle(entry);
  const trailing = navigatorRowTrailing(entry);
  const pullRequest = trailing?.kind === 'pull-request' ? trailing : undefined;
  const failed =
    review?.checks?.state === 'available' && review.checks.result === 'failed';
  const failedLabel = failed
    ? `Checks failed${pullRequest ? ` on #${pullRequest.number}` : ''}`
    : undefined;
  const changes =
    entry.changes.state === 'available' && entry.changes.count > 0
      ? entry.changes.count
      : undefined;
  const age = entry.headCommittedAt
    ? compactRelativeTime(entry.headCommittedAt, Date.now())
    : undefined;
  const { prefix, slug, end } = project
    ? { prefix: '', slug: entry.projectName, end: '' }
    : navigatorBranchParts(entry.name);
  const disclosure = [
    project?.identity,
    !project && (showEnvironment || computer)
      ? entry.environmentName
      : undefined,
    title,
    entry.name !== title ? entry.name : undefined,
    entry.path,
    project && changes !== undefined
      ? navigatorCardChangesLabel(entry.changes)
      : undefined,
    unavailable ? 'Unavailable' : undefined,
    failedLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  const label = `${navigatorEntryLabel(entry)}${failedLabel ? `, ${failedLabel.toLowerCase()}` : ''}${active ? ', Current' : ''}`;
  return (
    <SidebarMenuItem className={project ? 'group/heading' : undefined}>
      <NavigatorRowMenu
        onRetryChanges={onRetryChanges}
        entry={entry}
        context={context}
      >
        <div
          data-navigator-card=""
          className={cn(
            'flex min-w-0 items-center rounded-md',
            project ? 'h-8' : 'h-7',
            active ? 'bg-selection' : 'hover:bg-accent',
          )}
        >
          <TruncatedText
            text={disclosure}
            disclose="always"
            renderTrigger={(_label, clip) => (
              <button
                type="button"
                ref={attach}
                disabled={!entry.available}
                data-sidebar="menu-button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={onOpen}
                className={cn(
                  'flex h-full min-w-0 flex-1 cursor-pointer items-center rounded-md pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default disabled:opacity-50',
                  !pullRequest && 'pr-1',
                )}
              >
                {!project && (
                  <span className="mr-1.5 flex w-4 shrink-0 items-center justify-center">
                    {entry.main && (
                      <HouseIcon
                        aria-hidden="true"
                        className="size-3.5 text-muted-foreground"
                      />
                    )}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 items-center gap-1.5 pr-1">
                  <span
                    className={cn(
                      'flex min-w-0 leading-5',
                      project
                        ? 'text-ui font-semibold text-foreground'
                        : 'text-caption',
                    )}
                  >
                    {prefix && (
                      <span className="shrink-0 text-muted-foreground">
                        {prefix}
                      </span>
                    )}
                    {clip(
                      slug,
                      cn(
                        'min-w-0',
                        !project &&
                          (active ? 'text-foreground' : 'text-foreground-2'),
                      ),
                      project ? 'end' : { keep: end },
                    )}
                  </span>
                  {computer && <ComputerMark computer={computer} clip={clip} />}
                </span>
                <ChangesColumn
                  changes={changes}
                  className={project ? summaryReveal : undefined}
                />
                {!pullRequest && (
                  <span className={cn('w-12 shrink-0 text-right', quiet)}>
                    {age}
                  </span>
                )}
              </button>
            )}
          />
          {pullRequest && (
            <Button
              variant="ghost"
              size="xs"
              className="mr-1 h-5 w-12 shrink-0 cursor-pointer justify-end px-0.5"
              aria-label={`Open PR #${pullRequest.number} · ${entry.projectName} · ${entry.environmentName} · ${navigatorChecksLabel(review?.checks)}${pullRequest.merged ? ' · Merged' : ''}`}
              data-merged={pullRequest.merged ? '' : undefined}
              onClick={onOpenPullRequest}
            >
              <span className="flex items-center gap-0.5 text-2xs text-muted-foreground tabular-nums">
                {failed && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-del-fg"
                  />
                )}
                {pullRequest.merged && <GitMergeIcon aria-hidden="true" />}
                {pullRequest.text}
              </span>
            </Button>
          )}
        </div>
      </NavigatorRowMenu>
      {project && (
        <span className="absolute inset-y-0 right-13 flex w-8 items-center justify-end">
          {project.actions}
        </span>
      )}
    </SidebarMenuItem>
  );
}
