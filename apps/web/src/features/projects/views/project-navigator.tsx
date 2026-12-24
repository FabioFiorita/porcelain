import { openProjectDialog } from '../overlays';
import {
  projectPath,
  projectUnavailableMessage,
} from '@porcelain/client/projects/rules';
import { TruncatedText } from '@/shared/views/truncated-text';
import { formatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@/components/ui/kbd';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useState, type DragEvent, type KeyboardEvent } from 'react';

import { useElement } from '@/shared/hooks/use-element';
import { useAtomValue, useAtomSet, useAtomMount } from '@effect/atom-react';
import { useLocation } from '@tanstack/react-router';
import { KeyboardIcon, ListFilterIcon, SettingsIcon } from 'lucide-react';
import {
  readWorktreeNavigatorWithSnapshots,
  refreshWorktreeNavigator,
  refreshInventories,
  worktreeNavigatorState,
} from '@porcelain/client/projects';
import {
  emptyNavigatorFilter,
  movedNavigatorGroupOrder,
  navigatorComputerNotices,
  navigatorEntrySelected,
  navigatorFilterState,
  navigatorComputerSections,
  navigatorGroupMoves,
  navigatorGroupSlots,
  orderNavigatorGroups,
  type NavigatorEntry,
  type NavigatorGroupPlace,
} from '@porcelain/client/projects/rules';
import {
  EnvironmentGlyph,
  remoteConnectionStatus,
  remoteWorktreeSnapshots,
  UpdatesMenu,
  useConnectedContext,
} from '@/features/access/index';
import { usePreferences } from '@/features/preferences/index';
import type { RemoteConnection } from '@porcelain/client/access';
import type { WorktreeTarget } from '../rules/worktree-target';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { SearchField } from '@/shared/views/search-field';
import {
  Sidebar,
  SidebarContent,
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
import { ProjectActions, type ProjectOrderActions } from './project-actions';
import { NavigatorHeader } from './navigator-header';
import { NavigatorProjectHeader } from './navigator-project-header';
import { NavigatorPullRequestsRow } from './navigator-pull-requests-row';
import { NavigatorWorktreeRow } from './navigator-worktree-row';
import { OpenProjectMenu } from './open-project-menu';
import { rememberExpandedProjects, worktreeNavigatorViewport } from '../store';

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
  onManageComputers: () => void;
  onOpenShortcuts: () => void;
};

export function ProjectNavigator({
  remotes,
  selected,
  onSelect,
  onOpenPullRequest,
  onOpenProject,
  onOpenSettings,
  onManageComputers,
  showRemoteNotice,
  onOpenShortcuts,
}: Props) {
  const { connection } = useConnectedContext();
  useAtomValue(rememberExpandedProjects);
  const attachViewport = useAtomValue(
    worktreeNavigatorViewport(connection.environmentId),
  );
  const settingsButton = useElement<HTMLButtonElement>();
  const search = useElement<HTMLInputElement>();
  const firstEntry = useElement<HTMLElement>();
  const lastEntry = useElement<HTMLElement>();
  const connections = [
    connection,
    ...(remotes ?? []).map((entry) => entry.connection),
  ];
  const selection = selected
    ? {
        kind: 'worktree' as const,
        worktreeId: selected.worktreeId,
        environmentId: selected.remote ?? connection.environmentId,
      }
    : undefined;
  const {
    groups,
    allProjects,
    filters,
    loading,
    loadingWithoutSavedRows,
    neverRead,
  } = useAtomValue(
    readWorktreeNavigatorWithSnapshots({
      connections,
      snapshots: remoteWorktreeSnapshots(remotes ?? []),
      expandSingleCheckout: true,
      groupRepositories: true,
      compact: { selected: selection },
      summarizeCollapsed: true,
    }),
  );
  const state = useAtomValue(worktreeNavigatorState);
  const setState = useAtomSet(worktreeNavigatorState);
  const { preferences, setPreference } = usePreferences();
  const { query, filter } = state;
  useAtomMount(refreshInventories(connections));
  const retry = useAtomSet(refreshWorktreeNavigator(connections));
  const location = useLocation();
  const [menu, setMenu] = useState({
    pathname: location.pathname,
    open: false,
  });
  const [drag, setDrag] = useState<{
    key: string;
    over?: { key: string; place: 'before' | 'after' } | undefined;
  }>();
  const menuOpen = menu.pathname === location.pathname && menu.open;
  const setQuery = (query: string) =>
    setState((current) => ({ ...current, query }));
  const { filtered, computerName } = navigatorFilterState(filter, filters);
  const emptyTitle =
    query.trim() || filtered ? 'No matching worktrees' : 'No projects yet';
  const { setOpenMobile, isMobile } = useSidebar();
  const remoteId = (environmentId: string) =>
    environmentId === connection.environmentId ? null : environmentId;
  const notices = navigatorComputerNotices(
    allProjects,
    showRemoteNotice === true ? (selected?.remote ?? undefined) : undefined,
  );
  const setShowingAll = (key: string, showingAll: boolean) =>
    setState((current) => ({
      ...current,
      showingAll: { ...current.showingAll, [key]: showingAll },
    }));
  const ordered = orderNavigatorGroups(groups, preferences.projectOrder).map(
    (group) => ({
      ...group,
      sections: navigatorComputerSections(
        group.rows,
        group.computers,
        connection.environmentId,
      ),
    }),
  );
  const move = (key: string, place: NavigatorGroupPlace) =>
    setPreference(
      'projectOrder',
      movedNavigatorGroupOrder(
        navigatorGroupSlots(allProjects),
        preferences.projectOrder,
        key,
        place,
      ),
    );
  const orderKeys = ordered.map((group) => group.key);
  const orderActions = (index: number): ProjectOrderActions => {
    const moves = navigatorGroupMoves(
      allProjects,
      preferences.projectOrder,
      orderKeys,
      index,
    );
    const save = (order: (() => string[]) | undefined) =>
      order && (() => setPreference('projectOrder', order()));
    return { top: save(moves.top), up: save(moves.up), down: save(moves.down) };
  };
  const dragSource = (key: string, name: string) => ({
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', name);
      setDrag({ key });
    },
    onDragEnd: () => setDrag(undefined),
  });
  const dropTarget = (key: string) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!drag || drag.key === key) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const box = event.currentTarget.getBoundingClientRect();
      const place =
        event.clientY < box.top + box.height / 2 ? 'before' : 'after';
      if (drag.over?.key !== key || drag.over.place !== place)
        setDrag({ key: drag.key, over: { key, place } });
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!drag?.over || drag.key === key) return;
      event.preventDefault();
      move(
        drag.key,
        drag.over.place === 'before' ? { before: key } : { after: key },
      );
      setDrag(undefined);
    },
  });
  const moveBetweenRows = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const rows = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        '[data-navigator-row]:not(:disabled)',
      ),
    ];
    const at = rows.findIndex((row) => row === event.target);
    if (at === -1) return;
    event.preventDefault();
    if (event.key === 'ArrowDown') rows[at + 1]?.focus();
    else (rows[at - 1] ?? search.element)?.focus();
  };
  const visibleEntries = ordered
    .flatMap(({ sections }) => sections.flatMap(({ rows }) => rows))
    .filter(
      (entry) => entry.available || entry.pullRequest.state === 'available',
    );
  const firstKey = visibleEntries[0]?.key;
  const lastKey = visibleEntries.at(-1)?.key;
  const openWorktree = (entry: NavigatorEntry) => {
    if (!entry.worktreeId) return;
    onSelect({
      remote: remoteId(entry.environmentId),
      projectId: entry.projectId,
      worktreeId: entry.worktreeId,
    });
    setOpenMobile(false);
  };
  const row = (
    entry: (typeof groups)[number]['rows'][number],
    options: {
      showEnvironment: boolean;
      project?:
        | Parameters<typeof NavigatorWorktreeRow>[0]['project']
        | undefined;
    },
  ) => {
    const { source } = entry;
    let attach = entry.key === lastKey ? lastEntry.attach : undefined;
    if (entry.key === firstKey) attach = firstEntry.attach;
    return (
      <NavigatorWorktreeRow
        key={entry.key}
        entry={entry}
        active={
          selection !== undefined && navigatorEntrySelected(entry, selection)
        }
        project={options.project}
        showEnvironment={options.showEnvironment}
        unavailable={
          !entry.available && !source.saved && source.project.available
        }
        attach={attach}
        context={{
          connection:
            connections.find(
              (candidate) => candidate.environmentId === entry.environmentId,
            ) ?? connection,
          remoteStatus:
            source.connection.environmentId === connection.environmentId
              ? undefined
              : remoteConnectionStatus(source.connection.environmentId),
        }}
        onOpen={() => openWorktree(entry)}
        onOpenPullRequest={() => {
          onOpenPullRequest(entry);
          setOpenMobile(false);
        }}
        onRetryChanges={() => retry({ environmentId: entry.environmentId })}
      />
    );
  };
  const pullRequestsRow = (
    source: (typeof allProjects)[number],
    ownList: boolean,
  ) =>
    query.trim().length === 0 &&
    source.project.available && (
      <NavigatorPullRequestsRow
        connection={source.connection}
        target={{
          project: source.project,
          remote: remoteId(source.connection.environmentId),
        }}
        environmentName={source.environmentName}
        ownList={ownList}
      />
    );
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
        <div className="navigator-filters flex h-8 shrink-0 items-center gap-0.5 px-2">
          <SearchField
            ref={(element) => search.attach(element)}
            autoFocus={isMobile}
            data-autofocus={isMobile ? '' : undefined}
            label="Search worktrees"
            placeholder={computerName ? `Search on ${computerName}` : 'Search'}
            value={query}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                (event.key === 'ArrowDown' || firstKey === lastKey
                  ? firstEntry
                  : lastEntry
                ).element?.focus();
              }
            }}
          />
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
                {filtered && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-brand"
                  />
                )}
              </TooltipTrigger>
              <TooltipContent>
                {computerName
                  ? `Filter worktrees · ${computerName}`
                  : 'Filter worktrees'}
              </TooltipContent>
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
                  disabled={!filtered}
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
        <SidebarContent
          ref={loadingWithoutSavedRows ? undefined : attachViewport}
          onKeyDown={moveBetweenRows}
        >
          {ordered.map(
            (
              { key, sources, members, sections, rows, more, less, summary },
              index,
            ) => {
              const heading = members[0];
              if (!heading) return null;
              const grouped = key !== heading.key;
              const compact = !grouped && heading.singleCheckout;
              const owner = sources[0] ?? heading;
              const drop =
                drag?.over?.key === key ? drag.over.place : undefined;
              const identity = `${heading.project.name} · ${(grouped ? members : [owner]).map((source) => source.environmentName).join(', ')}`;
              const actions = (
                <ProjectActions
                  projectName={heading.project.name}
                  sources={(grouped ? members : [owner]).map((source) => ({
                    project: source.project,
                    environmentId: remoteId(source.connection.environmentId),
                    environmentName: source.environmentName,
                    environmentIcon: source.environmentIcon,
                  }))}
                  order={orderActions(index)}
                />
              );
              const missing = sources.filter(
                (source) => !source.saved && !source.project.available,
              );
              return (
                <div
                  key={key}
                  data-navigator-group={key}
                  data-dragging={drag?.key === key ? '' : undefined}
                  className="relative flex w-full min-w-0 flex-col px-2 pt-3 first:pt-1 data-dragging:opacity-50"
                  {...dropTarget(key)}
                  {...(compact ? dragSource(key, heading.project.name) : {})}
                >
                  {drop && (
                    <div
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-brand',
                        drop === 'after' && '-bottom-2',
                        drop === 'before' && 'top-1',
                      )}
                    />
                  )}
                  <Collapsible
                    open={heading.expanded}
                    onOpenChange={(open) =>
                      setState((current) => ({
                        ...current,
                        expanded: { ...current.expanded, [key]: open },
                      }))
                    }
                  >
                    {!compact && (
                      <NavigatorProjectHeader
                        name={heading.project.name}
                        identity={identity}
                        expanded={heading.expanded}
                        summary={summary}
                        actions={actions}
                        drag={dragSource(key, heading.project.name)}
                      />
                    )}
                    <CollapsibleContent>
                      {missing.map((source) => (
                        <div
                          key={source.key}
                          className="flex flex-col gap-2 py-1.5 pr-2 pl-3"
                        >
                          <p
                            role="status"
                            className="text-2xs text-muted-foreground"
                          >
                            {grouped ? `${source.environmentName}: ` : ''}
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
                                      remote: remoteId(
                                        source.connection.environmentId,
                                      ),
                                      project: source.project,
                                      ...(label === 'Reconnect' &&
                                      projectPath(source.project)
                                        ? {
                                            path: projectPath(source.project),
                                          }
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
                      ))}
                      {sections.map((section) => {
                        const source = section.rows[0]?.source;
                        return (
                          source && (
                            <SidebarMenu
                              key={section.label ?? key}
                              aria-label={section.label}
                            >
                              {section.label && (
                                <li
                                  aria-hidden="true"
                                  className="flex h-6 items-end px-2 pb-0.5 text-2xs font-medium text-muted-foreground"
                                >
                                  <TruncatedText text={section.label} />
                                </li>
                              )}
                              {section.rows.map((entry) =>
                                row(entry, {
                                  showEnvironment: grouped,
                                  project: compact
                                    ? { actions, identity }
                                    : undefined,
                                }),
                              )}
                              {sections.length > 1 &&
                                pullRequestsRow(source, false)}
                            </SidebarMenu>
                          )
                        );
                      })}
                      {(more > 0 || less) && (
                        <SidebarMenu>
                          <SidebarMenuItem>
                            <Button
                              variant="ghost"
                              size="xs"
                              className="w-full cursor-pointer justify-start"
                              data-navigator-row=""
                              onClick={() => setShowingAll(key, more > 0)}
                            >
                              <span className="pl-1 text-2xs text-muted-foreground">
                                {more > 0 ? `Show ${more} more` : 'Show less'}
                              </span>
                            </Button>
                          </SidebarMenuItem>
                        </SidebarMenu>
                      )}
                      {sections.length === 1 &&
                        rows[0] &&
                        pullRequestsRow(rows[0].source, true)}
                      {rows.length === 0 &&
                        missing.length === 0 &&
                        !loading && (
                          <p className="py-2 pr-2 pl-3 text-2xs text-muted-foreground">
                            No matching worktrees
                          </p>
                        )}
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              );
            },
          )}
          {!loading && groups.length === 0 && neverRead && (
            <Empty className="mt-1">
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
          {!loading && groups.length === 0 && !neverRead && (
            <p className="px-4 pt-4 pb-3 text-xs text-muted-foreground">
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
          <div role="status" className="flex min-w-0 shrink items-center">
            {notices.map((notice) => (
              <Button
                key={notice.environmentId}
                variant="ghost"
                className="min-w-0 shrink cursor-pointer"
                aria-label={`${notice.name} ${notice.state}. Manage computers`}
                onClick={onManageComputers}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    notice.state === 'reconnecting'
                      ? 'bg-warn'
                      : 'bg-muted-foreground',
                  )}
                />
                <TruncatedText
                  className="text-muted-foreground"
                  text={`${notice.name} ${notice.state}`}
                />
              </Button>
            ))}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <UpdatesMenu
              fallbackFocus={settingsButton}
              onManageComputers={onManageComputers}
            />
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
