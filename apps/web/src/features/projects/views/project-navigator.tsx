import { openProjectDialog } from '../overlays';
import {
  projectPath,
  projectUnavailableMessage,
} from '@porcelain/client/projects/rules';
import { TruncatedText } from '@/shared/views/truncated-text';
import { NavigatorRowMenu } from './navigator-row-menu';
import { relativeTime } from '@porcelain/client/history/rules';
import { formatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@/components/ui/kbd';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useState } from 'react';

import { useElement } from '@/shared/hooks/use-element';
import { useAtomValue, useAtomSet, useAtomMount } from '@effect/atom-react';
import { useLocation } from '@tanstack/react-router';
import {
  ChevronDownIcon,
  CircleAlertIcon,
  GitBranchIcon,
  GitMergeIcon,
  HouseIcon,
  KeyboardIcon,
  ListFilterIcon,
  SearchIcon,
  SettingsIcon,
} from 'lucide-react';
import {
  readWorktreeNavigatorWithSnapshots,
  refreshWorktreeNavigator,
  refreshInventories,
  worktreeNavigatorState,
} from '@porcelain/client/projects';
import {
  emptyNavigatorFilter,
  navigatorEntryLabel,
  navigatorEntrySelected,
  navigatorCardChangesLabel,
  navigatorGroupsBy,
  nameEnd,
  navigatorChecksLabel,
  navigatorRowTitle,
  navigatorRowTrailing,
  navigatorTouchedAt,
  navigatorVisibleRows,
  type NavigatorEntry,
} from '@porcelain/client/projects/rules';
import {
  EnvironmentGlyph,
  remoteConnectionStatus,
  remoteWorktreeSnapshots,
  UpdatesMenu,
  useConnectedContext,
} from '@/features/access/index';
import type { RemoteConnection } from '@porcelain/client/access';
import type { WorktreeTarget } from '../rules/worktree-target';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from '@/components/ui/input-group';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyContent,
} from '@/components/ui/empty';
import { Item, ItemContent, ItemMedia } from '@/components/ui/item';

import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { SwitchWorktreeBranchDialog } from './switch-worktree-branch';
import { DeleteWorktreeDialog } from './delete-worktree';
import { ProjectActions } from './project-actions';
import { ProjectHeading, ProjectReconnectingBadge } from './project-heading';
import { NavigatorHeader } from './navigator-header';
import { OpenProjectMenu } from './open-project-menu';

function entryIcon(entry: NavigatorEntry) {
  return entry.main ? HouseIcon : GitBranchIcon;
}

type Props = {
  remotes: readonly RemoteConnection[] | undefined;
  selected:
    | Pick<WorktreeTarget, 'remote' | 'projectId' | 'worktreeId'>
    | undefined;
  showRemoteNotice?: boolean | undefined;
  onSelect: (target: WorktreeTarget) => void;
  onOpenPullRequest: (entry: NavigatorEntry) => void;
  onOpenProject: (remote: RemoteConnection | null) => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
};

export function ProjectNavigator({
  remotes,
  selected,
  onSelect,
  onOpenPullRequest,
  onOpenProject,
  onOpenSettings,
  showRemoteNotice,
  onOpenShortcuts,
}: Props) {
  const { connection } = useConnectedContext();
  const settingsButton = useElement<HTMLButtonElement>();
  const firstEntry = useElement<HTMLElement>();
  const lastEntry = useElement<HTMLElement>();
  const connections = [
    connection,
    ...(remotes ?? []).map((entry) => entry.connection),
  ];
  const { projects, allProjects, filters, loading, neverRead } = useAtomValue(
    readWorktreeNavigatorWithSnapshots({
      connections,
      snapshots: remoteWorktreeSnapshots(remotes ?? []),
      expandSingleCheckout: true,
      groupRepositories: true,
    }),
  );
  const state = useAtomValue(worktreeNavigatorState);
  const setState = useAtomSet(worktreeNavigatorState);
  const { query, filter } = state;
  useAtomMount(refreshInventories(connections));
  const retry = useAtomSet(refreshWorktreeNavigator(connections));
  const location = useLocation();
  const [menu, setMenu] = useState({
    pathname: location.pathname,
    open: false,
  });
  const menuOpen = menu.pathname === location.pathname && menu.open;
  const setQuery = (query: string) =>
    setState((current) => ({ ...current, query }));
  const filtered =
    filter.projects !== undefined || filter.environments !== undefined;
  const emptyTitle =
    query.trim() || filtered ? 'No matching worktrees' : 'No projects yet';
  const { setOpenMobile, isMobile } = useSidebar();
  const checkoutSelection = selected
    ? {
        kind: 'worktree' as const,
        worktreeId: selected.worktreeId,
        environmentId: selected.remote ?? connection.environmentId,
      }
    : undefined;
  const selection = checkoutSelection;
  const searching = query.trim().length > 0;
  const shownProjects = projects.map((source) => ({
    source,
    reconnecting:
      showRemoteNotice &&
      selected?.remote === source.connection.environmentId &&
      selected.projectId === source.project.id,
    actions: (
      <ProjectActions
        project={source.project}
        environmentId={
          source.connection.environmentId === connection.environmentId
            ? null
            : source.connection.environmentId
        }
        environmentName={source.environmentName}
      />
    ),
    shown: navigatorVisibleRows(source.entries, {
      selectedKey: source.entries.find(
        (entry) =>
          selection !== undefined && navigatorEntrySelected(entry, selection),
      )?.key,
      showAll: state.showingAll[source.key] === true,
      searching,
    }),
  }));
  const groups = navigatorGroupsBy(
    shownProjects,
    ({ source }) => source.groupKey,
  );
  const members = navigatorGroupsBy(allProjects, (source) => source.groupKey);
  const setShowingAll = (key: string, showingAll: boolean) =>
    setState((current) => ({
      ...current,
      showingAll: { ...current.showingAll, [key]: showingAll },
    }));
  const visibleEntries = [...groups.values()]
    .flat()
    .flatMap(({ source, shown }) => (source.expanded ? shown.rows : []))
    .filter(
      (entry) => entry.available || entry.pullRequest.state === 'available',
    );
  const firstKey = visibleEntries[0]?.key;
  const lastKey = visibleEntries.at(-1)?.key;
  const openWorktree = (entry: NavigatorEntry) => {
    if (!entry.worktreeId) return;
    onSelect({
      remote:
        entry.environmentId === connection.environmentId
          ? null
          : entry.environmentId,
      projectId: entry.projectId,
      worktreeId: entry.worktreeId,
    });
    setOpenMobile(false);
  };
  return (
    <div className="review-navigator h-full min-h-0 overflow-hidden bg-frame text-ui [--sidebar:var(--frame)] [--sidebar-foreground:var(--foreground)] [--muted:var(--card)] [--secondary:var(--card)] [--sidebar-accent:var(--card)]">
      <Sidebar
        role="navigation"
        collapsible="none"
        className="h-full w-full min-h-0 overflow-hidden"
        aria-label="Projects and worktrees"
      >
        <NavigatorHeader>
          <div className="ml-auto flex shrink-0 items-center">
            <OpenProjectMenu remotes={remotes} onOpenProject={onOpenProject} />
          </div>
        </NavigatorHeader>
        <div className="navigator-filters mb-2 flex items-center gap-1 px-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroupInput
              autoFocus={isMobile}
              data-autofocus={isMobile ? '' : undefined}
              type="search"
              aria-label="Search worktrees"
              placeholder="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query.length > 0) {
                  event.stopPropagation();
                  setQuery('');
                }
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  (event.key === 'ArrowDown' || firstKey === lastKey
                    ? firstEntry
                    : lastEntry
                  ).element?.focus();
                }
              }}
            />
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
          </InputGroup>
          <DropdownMenu
            open={menuOpen}
            onOpenChange={(open) =>
              setMenu({ pathname: location.pathname, open })
            }
          >
            <Tooltip hoverable={false}>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <SidebarGroupAction
                        aria-label="Filter worktrees"
                        className="relative top-0 right-0 w-6 cursor-pointer"
                      />
                    }
                  />
                }
              >
                <ListFilterIcon />
              </TooltipTrigger>
              <TooltipContent>Filter worktrees</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="start"
              className="flex max-h-[min(24rem,var(--available-height))] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-y-hidden"
            >
              <div className="-m-1 min-h-0 overflow-y-auto p-1">
                {filters.map((section) => (
                  <DropdownMenuGroup key={section.key}>
                    <DropdownMenuLabel>{section.label}</DropdownMenuLabel>
                    {section.items.map((option) => (
                      <DropdownMenuCheckboxItem
                        key={option.id}
                        value={option.id}
                        className="cursor-pointer"
                        checked={option.checked}
                        closeOnSelect={false}
                        onCheckedChange={() =>
                          setState((current) => ({
                            ...current,
                            filter: {
                              ...current.filter,
                              [section.key]: option.next,
                            },
                          }))
                        }
                      >
                        {option.icon && <EnvironmentGlyph icon={option.icon} />}
                        <TruncatedText
                          propagateEscape
                          text={option.label}
                          className="min-w-0 flex-1"
                        />
                      </DropdownMenuCheckboxItem>
                    ))}
                    <DropdownMenuSeparator />
                  </DropdownMenuGroup>
                ))}
                <DropdownMenuItem
                  className="cursor-pointer"
                  onSelect={() =>
                    setState((current) => ({
                      ...current,
                      filter: emptyNavigatorFilter,
                    }))
                  }
                >
                  Clear filters
                </DropdownMenuItem>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <SidebarContent>
          {[...groups].map(([key, rows]) => {
            const group = members.get(key) ?? [];
            const first = rows[0];
            if (!first) return null;
            const heading = group[0] ?? first.source;
            const grouped = key !== heading.key;
            const compact = !grouped && first.source.singleCheckout;
            return (
              <SidebarGroup key={key} className={compact ? 'py-0' : 'mb-3'}>
                <Collapsible
                  open={heading.expanded}
                  onOpenChange={(open) =>
                    setState((current) => ({
                      ...current,
                      expanded: { ...current.expanded, [key]: open },
                    }))
                  }
                  className="group/project"
                >
                  {!compact && (
                    <div className="flex min-w-0 items-center gap-1">
                      <ProjectHeading
                        projectName={heading.project.name}
                        environmentName={
                          grouped ? undefined : heading.environmentName
                        }
                        environmentIcon={heading.environmentIcon}
                        showEnvironment={!grouped && connections.length > 1}
                        reconnecting={!grouped && first.reconnecting}
                      />
                      {grouped
                        ? group.map((source) => (
                            <ProjectActions
                              key={source.key}
                              project={source.project}
                              environmentId={
                                source.connection.environmentId ===
                                connection.environmentId
                                  ? null
                                  : source.connection.environmentId
                              }
                              environmentName={source.environmentName}
                              icon={
                                <EnvironmentGlyph
                                  icon={source.environmentIcon}
                                />
                              }
                            />
                          ))
                        : first.actions}
                      <Tooltip hoverable={false}>
                        <TooltipTrigger
                          render={
                            <CollapsibleTrigger
                              render={
                                <SidebarGroupAction
                                  className="relative top-0 right-0 w-6 cursor-pointer"
                                  aria-label={`${heading.expanded ? 'Collapse' : 'Expand'} ${heading.project.name}${grouped ? '' : ` · ${heading.environmentName}`}`}
                                />
                              }
                            />
                          }
                        >
                          <ChevronDownIcon className="group-data-closed/project:-rotate-90" />
                        </TooltipTrigger>
                        <TooltipContent>
                          {heading.expanded
                            ? 'Collapse project'
                            : 'Expand project'}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  )}
                  {rows.map(({ source }) => (
                    <div key={source.key}>
                      {source.saved && (
                        <p
                          role="status"
                          className="px-2 py-2 text-xs text-muted-foreground"
                        >
                          {grouped
                            ? `${source.environmentName} unavailable`
                            : 'Computer unavailable'}
                        </p>
                      )}
                      {!source.saved && !source.project.available && (
                        <div className="flex flex-col gap-2 px-2 py-2">
                          <p
                            role="status"
                            className="text-xs text-muted-foreground"
                          >
                            {projectUnavailableMessage(source.project)}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {['Reconnect', 'Choose folder'].map((label) => (
                              <Button
                                key={label}
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  void openProjectDialog.open({
                                    payload: {
                                      remote:
                                        source.connection.environmentId ===
                                        connection.environmentId
                                          ? null
                                          : source.connection.environmentId,
                                      project: source.project,
                                      ...(label === 'Reconnect' &&
                                      projectPath(source.project)
                                        ? { path: projectPath(source.project) }
                                        : {}),
                                    },
                                  })
                                }
                              >
                                {label}
                              </Button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  <CollapsibleContent>
                    {rows.map(({ source, shown, actions, reconnecting }) => (
                      <SidebarMenu key={source.key}>
                        {shown.rows.map((entry) => {
                          const active =
                            selection !== undefined &&
                            navigatorEntrySelected(entry, selection);
                          const review =
                            entry.pullRequest.state === 'available'
                              ? entry.pullRequest
                              : undefined;
                          const title = navigatorRowTitle(entry);
                          const trailing = navigatorRowTrailing(entry);
                          const EntryIcon = entryIcon(entry);
                          const failed =
                            review?.checks?.state === 'available' &&
                            review.checks.result === 'failed';
                          const failedOn =
                            trailing?.kind === 'pull-request'
                              ? ` on #${trailing.number}`
                              : '';
                          const failedLabel = failed
                            ? `Checks failed${failedOn}`
                            : undefined;
                          const touched = compact
                            ? navigatorTouchedAt(entry)
                            : undefined;
                          const disclosure = [
                            compact ? entry.projectName : undefined,
                            compact || grouped
                              ? entry.environmentName
                              : undefined,
                            title,
                            entry.name !== title ? entry.name : undefined,
                            entry.path,
                            compact &&
                            entry.changes.state === 'available' &&
                            entry.changes.count > 0
                              ? navigatorCardChangesLabel(entry.changes)
                              : undefined,
                            touched
                              ? relativeTime(touched, Date.now())
                              : undefined,
                            failedLabel,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          let attach =
                            entry.key === lastKey
                              ? lastEntry.attach
                              : undefined;
                          if (entry.key === firstKey)
                            attach = firstEntry.attach;
                          const label = `${navigatorEntryLabel(entry)}${failedLabel ? `, ${failedLabel.toLowerCase()}` : ''}${active ? ', Current' : ''}`;
                          return (
                            <SidebarMenuItem
                              key={entry.key}
                              className={
                                compact
                                  ? 'flex min-w-0 items-center'
                                  : undefined
                              }
                            >
                              <NavigatorRowMenu
                                onRetryChanges={() =>
                                  retry({ environmentId: entry.environmentId })
                                }
                                entry={entry}
                                context={{
                                  connection:
                                    connections.find(
                                      (candidate) =>
                                        candidate.environmentId ===
                                        source.connection.environmentId,
                                    ) ?? connection,
                                  remoteStatus:
                                    source.connection.environmentId ===
                                    connection.environmentId
                                      ? undefined
                                      : remoteConnectionStatus(
                                          source.connection.environmentId,
                                        ),
                                }}
                              >
                                <div
                                  data-navigator-card=""
                                  className={cn(
                                    'relative rounded-md',
                                    active ? 'bg-selection' : 'hover:bg-accent',
                                    compact && 'flex min-w-0 items-center',
                                  )}
                                >
                                  <TruncatedText
                                    text={disclosure}
                                    disclose="always"
                                    renderTrigger={(_label, clip) => (
                                      <Item
                                        className={cn(
                                          'w-full cursor-pointer text-left text-ui leading-4.5',
                                          compact
                                            ? 'min-w-0 flex-1 py-2'
                                            : 'py-1.5',
                                        )}
                                        data-sidebar="menu-button"
                                        size="xs"
                                        aria-label={label}
                                        aria-current={
                                          active ? 'page' : undefined
                                        }
                                        onClick={() => openWorktree(entry)}
                                        render={
                                          <button
                                            type="button"
                                            ref={attach}
                                            disabled={!entry.available}
                                          />
                                        }
                                      >
                                        {!compact && (
                                          <ItemMedia className="self-start">
                                            <EntryIcon className="mt-0.5 size-3.5 text-muted-foreground" />
                                          </ItemMedia>
                                        )}
                                        <ItemContent className="min-w-0">
                                          <div className="flex min-w-0 items-center gap-1">
                                            {clip(
                                              compact
                                                ? entry.projectName
                                                : title,
                                              cn(
                                                'min-w-0',
                                                !compact && 'flex-1',
                                                active
                                                  ? 'font-semibold'
                                                  : 'font-medium',
                                              ),
                                              !compact &&
                                                entry.displayTitle === undefined
                                                ? { keep: nameEnd(title) }
                                                : 'end',
                                            )}
                                            {compact && (
                                              <EnvironmentGlyph
                                                icon={source.environmentIcon}
                                                className="size-3 shrink-0 text-muted-foreground"
                                                aria-hidden="true"
                                              />
                                            )}
                                            {reconnecting &&
                                              (compact ||
                                                (grouped && active)) && (
                                                <ProjectReconnectingBadge
                                                  environmentName={
                                                    source.environmentName
                                                  }
                                                />
                                              )}
                                            {failed && (
                                              <CircleAlertIcon
                                                className="size-3 shrink-0 text-del-fg"
                                                aria-hidden="true"
                                              />
                                            )}
                                          </div>
                                          {!compact && (
                                            <NavigatorRowMeta
                                              entry={entry}
                                              showEnvironment={grouped}
                                              pullRequest={
                                                trailing?.kind ===
                                                'pull-request'
                                                  ? trailing
                                                  : undefined
                                              }
                                            />
                                          )}
                                        </ItemContent>
                                      </Item>
                                    )}
                                  />
                                  {trailing?.kind === 'pull-request' && (
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      className={cn(
                                        'shrink-0 cursor-pointer',
                                        compact
                                          ? 'mr-0.5'
                                          : 'absolute right-0.5 bottom-1',
                                      )}
                                      aria-label={`Open PR #${trailing.number} · ${entry.projectName} · ${entry.environmentName} · ${navigatorChecksLabel(review?.checks)}${trailing.merged ? ' · Merged' : ''}`}
                                      data-merged={
                                        trailing.merged ? '' : undefined
                                      }
                                      onClick={() => {
                                        onOpenPullRequest(entry);
                                        setOpenMobile(false);
                                      }}
                                    >
                                      <PullRequestMark trailing={trailing} />
                                    </Button>
                                  )}
                                </div>
                              </NavigatorRowMenu>
                              {compact && actions}
                            </SidebarMenuItem>
                          );
                        })}
                        {(shown.more > 0 || shown.less) && (
                          <SidebarMenuItem>
                            <Button
                              variant="ghost"
                              size="xs"
                              className="w-full cursor-pointer justify-start"
                              onClick={() =>
                                setShowingAll(source.key, shown.more > 0)
                              }
                            >
                              <span className="text-2xs text-muted-foreground">
                                {shown.more > 0
                                  ? `Show ${shown.more} more`
                                  : 'Show less'}
                              </span>
                            </Button>
                          </SidebarMenuItem>
                        )}
                        {source.entries.length === 0 && !loading && (
                          <p className="px-2 py-3 text-xs text-muted-foreground">
                            No matching worktrees
                          </p>
                        )}
                      </SidebarMenu>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              </SidebarGroup>
            );
          })}
          {!loading && projects.length === 0 && neverRead && (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Couldn’t reach Porcelain</EmptyTitle>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" onClick={() => retry(undefined)}>
                  Try again
                </Button>
              </EmptyContent>
            </Empty>
          )}
          {!loading && projects.length === 0 && !neverRead && (
            <p className="px-4 py-3 text-xs text-muted-foreground">
              {emptyTitle}
            </p>
          )}
        </SidebarContent>
        <footer
          role="group"
          aria-label="Navigator controls"
          className="navigator-footer flex shrink-0 items-center gap-1 p-2"
        >
          <Tooltip hoverable={false}>
            <TooltipTrigger
              render={
                <Button
                  ref={(element) => settingsButton.attach(element)}
                  variant="ghost"
                  className="min-w-0 shrink"
                  aria-label="Settings"
                  onClick={onOpenSettings}
                />
              }
            >
              <SettingsIcon className="text-muted-foreground" />
              <TruncatedText text="Settings" />
            </TooltipTrigger>
            <TooltipContent role="tooltip">
              Settings <Kbd>{formatForDisplay(SHORTCUTS.openSettings)}</Kbd>
            </TooltipContent>
          </Tooltip>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <UpdatesMenu fallbackFocus={settingsButton} />
            <Tooltip hoverable={false}>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Keyboard shortcuts"
                    onClick={onOpenShortcuts}
                  />
                }
              >
                <KeyboardIcon className="text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent role="tooltip">
                Keyboard shortcuts{' '}
                <Kbd>{formatForDisplay(SHORTCUTS.openShortcuts)}</Kbd>
              </TooltipContent>
            </Tooltip>
          </div>
        </footer>
      </Sidebar>
      <DeleteWorktreeDialog />
      <SwitchWorktreeBranchDialog />
    </div>
  );
}

type PullRequestTrailing = Extract<
  NonNullable<ReturnType<typeof navigatorRowTrailing>>,
  { kind: 'pull-request' }
>;

function PullRequestMark({ trailing }: { trailing: PullRequestTrailing }) {
  return (
    <span className="flex items-center gap-0.5 text-2xs text-muted-foreground tabular-nums">
      {trailing.merged && <GitMergeIcon aria-hidden="true" />}
      {trailing.text}
    </span>
  );
}

function NavigatorRowMeta({
  entry,
  pullRequest,
  showEnvironment,
}: {
  entry: NavigatorEntry;
  pullRequest: PullRequestTrailing | undefined;
  showEnvironment: boolean;
}) {
  const branch = entry.displayTitle === undefined ? undefined : entry.branch;
  const label = navigatorCardChangesLabel(entry.changes);
  const changes = label === '—' || label === '' ? undefined : label;
  const touched = navigatorTouchedAt(entry);
  return (
    <div className="flex h-4 min-w-0 items-center gap-2 text-2xs leading-4 text-muted-foreground">
      <div className="flex h-4 min-w-0 flex-1 flex-wrap justify-between gap-x-2 overflow-hidden">
        {(branch || changes || showEnvironment) && (
          <span className="flex max-w-full min-w-0">
            {showEnvironment && (
              <TruncatedText
                className="max-w-1/2 shrink-0"
                text={entry.environmentName}
              />
            )}
            {branch && (
              <TruncatedText
                className={showEnvironment ? 'min-w-0' : 'max-w-full shrink-0'}
                text={showEnvironment ? `\u00a0· ${branch}` : branch}
                cut={{ keep: nameEnd(branch) }}
              />
            )}
            {changes && (
              <TruncatedText
                className="min-w-0"
                text={
                  branch || showEnvironment ? `\u00a0· ${changes}` : changes
                }
              />
            )}
          </span>
        )}
        {touched && (
          <span className="shrink-0 tabular-nums">
            {relativeTime(touched, Date.now())}
          </span>
        )}
      </div>
      {pullRequest !== undefined && (
        <span
          aria-hidden="true"
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'xs' }),
            'invisible h-4 shrink-0',
          )}
        >
          <PullRequestMark trailing={pullRequest} />
        </span>
      )}
    </div>
  );
}
