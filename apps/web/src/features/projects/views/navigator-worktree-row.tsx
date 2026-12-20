import type { ReactNode, Ref } from 'react';
import { GitBranchIcon, GitMergeIcon, HouseIcon } from 'lucide-react';
import { compactRelativeTime } from '@porcelain/client/history/rules';
import type { EnvironmentIcon } from '@porcelain/client/access/rules';
import {
  nameEnd,
  navigatorCardChangesLabel,
  navigatorChecksLabel,
  navigatorEntryLabel,
  navigatorRowTitle,
  navigatorRowTrailing,
  type NavigatorEntry,
} from '@porcelain/client/projects/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { TruncatedText } from '@/shared/views/truncated-text';
import { Item, ItemContent, ItemMedia } from '@/components/ui/item';
import { Button } from '@/components/ui/button';
import { SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/shared/lib/utils';
import { NavigatorRowMenu } from './navigator-row-menu';
import { ComputerLabel, ProjectReconnectingBadge } from './project-heading';

type Props = {
  entry: NavigatorEntry;
  active: boolean;
  project?:
    | {
        computer: { name: string; icon: EnvironmentIcon } | undefined;
        actions: ReactNode;
      }
    | undefined;
  showEnvironment: boolean;
  reconnecting: boolean;
  unavailable: boolean;
  attach: Ref<HTMLButtonElement> | undefined;
  context: ConnectionContext;
  onOpen: () => void;
  onOpenPullRequest: () => void;
  onRetryChanges: () => void;
};

export function NavigatorWorktreeRow({
  entry,
  active,
  project,
  showEnvironment,
  reconnecting,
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
  const name = project ? entry.projectName : entry.name;
  const subtitle = project ? undefined : entry.displayTitle;
  const disclosure = [
    project ? entry.projectName : undefined,
    project || showEnvironment ? entry.environmentName : undefined,
    title,
    entry.name !== title ? entry.name : undefined,
    entry.path,
    project && changes !== undefined
      ? navigatorCardChangesLabel(entry.changes)
      : undefined,
    project ? age : undefined,
    failedLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  const label = `${navigatorEntryLabel(entry)}${failedLabel ? `, ${failedLabel.toLowerCase()}` : ''}${active ? ', Current' : ''}`;
  const Icon = entry.main ? HouseIcon : GitBranchIcon;
  let attention: ReactNode = unavailable ? 'Unavailable' : undefined;
  if (reconnecting)
    attention = (
      <ProjectReconnectingBadge environmentName={entry.environmentName} />
    );
  return (
    <SidebarMenuItem
      className={
        project ? 'group/heading flex min-w-0 items-center gap-0.5' : undefined
      }
    >
      <NavigatorRowMenu
        onRetryChanges={onRetryChanges}
        entry={entry}
        context={context}
      >
        <div
          data-navigator-card=""
          className={cn(
            'flex min-w-0 items-start rounded-md',
            active ? 'bg-selection' : 'hover:bg-accent',
          )}
        >
          <TruncatedText
            text={disclosure}
            disclose="always"
            renderTrigger={(_label, clip) => (
              <Item
                className={cn(
                  'w-full min-w-0 flex-1 cursor-pointer flex-nowrap items-start gap-2 border-0 py-1 text-left',
                  project ? 'px-2' : 'pr-1 pl-2',
                )}
                data-sidebar="menu-button"
                size="xs"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={onOpen}
                render={
                  <button
                    type="button"
                    ref={attach}
                    disabled={!entry.available}
                  />
                }
              >
                {!project && (
                  <ItemMedia className="h-5">
                    <Icon
                      className={cn(
                        'size-3.5',
                        active ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    />
                  </ItemMedia>
                )}
                <ItemContent className="gap-0">
                  <div className="flex h-5 min-w-0 items-center gap-2">
                    {clip(
                      name,
                      cn(
                        'min-w-0 leading-5',
                        project
                          ? 'text-ui font-semibold text-foreground'
                          : cn(
                              'text-caption',
                              active ? 'text-foreground' : 'text-foreground-2',
                            ),
                        !project?.computer && 'flex-1',
                      ),
                      project || subtitle ? 'end' : { keep: nameEnd(name) },
                    )}
                    {project?.computer && (
                      <ComputerLabel
                        name={project.computer.name}
                        icon={project.computer.icon}
                        className="flex-1"
                      />
                    )}
                    <RowSignals changes={changes} age={age} />
                  </div>
                  {(subtitle || attention) && (
                    <div className="flex min-w-0 items-center gap-1 pb-0.5 text-2xs leading-4 text-muted-foreground">
                      {subtitle && clip(subtitle, 'min-w-0', 'end')}
                      {!subtitle && attention}
                    </div>
                  )}
                </ItemContent>
              </Item>
            )}
          />
          {pullRequest && (
            <Button
              variant="ghost"
              size="xs"
              className="mt-0.5 mr-0.5 h-5 shrink-0 cursor-pointer px-1.5"
              aria-label={`Open PR #${pullRequest.number} · ${entry.projectName} · ${entry.environmentName} · ${navigatorChecksLabel(review?.checks)}${pullRequest.merged ? ' · Merged' : ''}`}
              data-merged={pullRequest.merged ? '' : undefined}
              onClick={onOpenPullRequest}
            >
              <span className="flex items-center gap-1 text-2xs text-muted-foreground tabular-nums">
                {failed && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-del-fg"
                  />
                )}
                {pullRequest.merged && <GitMergeIcon aria-hidden="true" />}
                {pullRequest.text}
              </span>
            </Button>
          )}
        </div>
      </NavigatorRowMenu>
      {project?.actions}
    </SidebarMenuItem>
  );
}

function RowSignals({
  changes,
  age,
}: {
  changes: number | undefined;
  age: string | undefined;
}) {
  if (changes === undefined && age === undefined) return null;
  return (
    <span className="flex shrink-0 items-center gap-2 text-2xs leading-5 font-normal text-muted-foreground tabular-nums">
      {changes !== undefined && (
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-warn" />
          {changes}
        </span>
      )}
      {age}
    </span>
  );
}
