import { openProjectDialog } from '../overlays';
import {
  projectPath,
  projectUnavailableMessage,
} from '@porcelain/client/projects/rules';
import { TruncatedText } from '@/shared/views/truncated-text';
import { formatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@/components/ui/kbd';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useState, type DragEvent } from 'react';

import { useElement } from '@/shared/hooks/use-element';
import { useAtomValue, useAtomSet, useAtomMount } from '@effect/atom-react';
import { useLocation } from '@tanstack/react-router';
import {
  ChevronDownIcon,
  KeyboardIcon,
  ListFilterIcon,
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
  movedNavigatorGroupOrder,
  navigatorEntrySelected,
  navigatorGroupSlots,
  navigatorRowsBySource,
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
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { SearchField } from '@/shared/views/search-field';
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
import {
  ComputerLabel,
  ProjectHeading,
  ProjectReconnectingBadge,
} from './project-heading';
import { NavigatorHeader } from './navigator-header';
import { NavigatorWorktreeRow } from './navigator-worktree-row';
import { OpenProjectMenu } from './open-project-menu';
import { worktreeNavigatorViewport } from '../store';

const ALL_COMPUTERS = 'all';
const hoverReveal =
  'transition-opacity pointer-fine:opacity-0 group-hover/heading:opacity-100! group-focus-within/heading:opacity-100! focus-visible:opacity-100!';
const menuReveal = `${hoverReveal} aria-expanded:opacity-100!`;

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
  const attachViewport = useAtomValue(
    worktreeNavigatorViewport(connection.environmentId),
  );
  const settingsButton = useElement<HTMLButtonElement>();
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
  const computers =
    filters.find((section) => section.key === 'environments')?.items ?? [];
  const computerFilter = computers.length > 1;
  const onlyComputer =
    filter.environments?.length === 1 ? filter.environments[0] : undefined;
  const computerChoice =
    filter.environments === undefined ? ALL_COMPUTERS : onlyComputer;
  const showComputers = computerFilter && computerChoice === ALL_COMPUTERS;
  const filterSections = computerFilter
    ? filters.filter((section) => section.key !== 'environments')
    : filters;
  const filtered =
    filter.projects !== undefined || filter.environments !== undefined;
  const emptyTitle =
    query.trim() || filtered ? 'No matching worktrees' : 'No projects yet';
  const { setOpenMobile, isMobile } = useSidebar();
  const remoteId = (environmentId: string) =>
    environmentId === connection.environmentId ? null : environmentId;
  const reconnecting = (source: (typeof groups)[number]['sources'][number]) =>
    showRemoteNotice === true &&
    selected?.remote === source.connection.environmentId &&
    selected.projectId === source.project.id;
  const setShowingAll = (key: string, showingAll: boolean) =>
    setState((current) => ({
      ...current,
      showingAll: { ...current.showingAll, [key]: showingAll },
    }));
  const ordered = orderNavigatorGroups(groups, preferences.projectOrder).map(
    (group) => ({
      ...group,
      split: group.sources.length > 1,
      sections: navigatorRowsBySource(group.sources, group.rows),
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
  const orderActions = (index: number): ProjectOrderActions => {
    const key = ordered[index]?.key;
    const previous = ordered[index - 1]?.key;
    const next = ordered[index + 1]?.key;
    return {
      top: key && previous ? () => move(key, 'top') : undefined,
      up: key && previous ? () => move(key, { before: previous }) : undefined,
      down: key && next ? () => move(key, { after: next }) : undefined,
    };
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
        reconnecting={reconnecting(source)}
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
        <div className="navigator-filters flex items-center gap-1 px-2">
          <SearchField
            autoFocus={isMobile}
            data-autofocus={isMobile ? '' : undefined}
            label="Search worktrees"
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
              </TooltipTrigger>
              <TooltipContent>Filter worktrees</TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="start"
              className="flex max-h-[min(24rem,var(--available-height))] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-y-hidden"
            >
              <div className="-m-1 min-h-0 overflow-y-auto p-1">
                {filterSections.map((section) => (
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
        {computerFilter && (
          <Tabs
            className="mt-2 px-2"
            value={computerChoice ?? null}
            onValueChange={(next: unknown) =>
              setState((current) => ({
                ...current,
                filter: {
                  ...current.filter,
                  environments:
                    typeof next === 'string' && next !== ALL_COMPUTERS
                      ? [next]
                      : undefined,
                },
              }))
            }
          >
            <TabsList
              aria-label="Computer"
              className="h-7! w-full bg-selection"
            >
              <TabsTrigger value={ALL_COMPUTERS} className="flex-none px-2">
                All
              </TabsTrigger>
              {computers.map((computer) => (
                <TabsTrigger
                  key={computer.id}
                  value={computer.id}
                  className="min-w-0 px-2"
                >
                  {computer.icon && <EnvironmentGlyph icon={computer.icon} />}
                  <TruncatedText text={computer.label} />
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <SidebarContent
          className="pt-1"
          ref={loadingWithoutSavedRows ? undefined : attachViewport}
        >
          {ordered.map(
            (
              { key, sources, members, rows, more, less, split, sections },
              index,
            ) => {
              const heading = members[0];
              if (!heading) return null;
              const grouped = key !== heading.key;
              const compact = !grouped && heading.singleCheckout;
              const owner = sources[0] ?? heading;
              const order = orderActions(index);
              const drop =
                drag?.over?.key === key ? drag.over.place : undefined;
              const actions = (source: typeof owner) => (
                <ProjectActions
                  project={source.project}
                  environmentId={remoteId(source.connection.environmentId)}
                  environmentName={source.environmentName}
                  showComputer={split}
                  order={order}
                  className={menuReveal}
                />
              );
              const computer =
                showComputers && !split
                  ? { name: owner.environmentName, icon: owner.environmentIcon }
                  : undefined;
              return (
                <SidebarGroup
                  key={key}
                  data-navigator-group={key}
                  data-dragging={drag?.key === key ? '' : undefined}
                  className="relative py-0 pt-4 first:pt-1 data-dragging:opacity-50"
                  {...dropTarget(key)}
                  {...(compact ? dragSource(key, heading.project.name) : {})}
                >
                  {drop && (
                    <div
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-brand',
                        drop === 'after' && '-bottom-2.5',
                        drop === 'before' && (index ? 'top-1.5' : 'top-0'),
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
                    className="group/project"
                  >
                    {!compact && (
                      <div
                        className="group/heading flex min-w-0 items-center gap-0.5 pr-0.5"
                        {...dragSource(key, heading.project.name)}
                      >
                        <ProjectHeading
                          projectName={heading.project.name}
                          environmentName={
                            grouped && split ? undefined : owner.environmentName
                          }
                          environmentIcon={owner.environmentIcon}
                          showEnvironment={computer !== undefined}
                          reconnecting={!split && reconnecting(owner)}
                        />
                        {!split && actions(owner)}
                        <Tooltip hoverable={false}>
                          <TooltipTrigger
                            render={
                              <CollapsibleTrigger
                                render={
                                  <SidebarGroupAction
                                    className={cn(
                                      'relative top-0 right-0 w-6 cursor-pointer',
                                      hoverReveal,
                                      'group-data-closed/project:opacity-100!',
                                    )}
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
                    <CollapsibleContent>
                      {sections.map(({ source, rows: sourceRows }) => (
                        <div key={source.key}>
                          {split && (
                            <div className="group/heading mt-1 flex min-w-0 items-center gap-1 py-0.5 pr-0.5 pl-2">
                              <ComputerLabel
                                name={source.environmentName}
                                icon={source.environmentIcon}
                                className="flex-1"
                              />
                              {reconnecting(source) && (
                                <ProjectReconnectingBadge
                                  environmentName={source.environmentName}
                                />
                              )}
                              {actions(source)}
                            </div>
                          )}
                          {source.saved && (
                            <p
                              role="status"
                              className="px-2 py-1.5 text-2xs text-muted-foreground"
                            >
                              Computer unavailable
                            </p>
                          )}
                          {!source.saved && !source.project.available && (
                            <div className="flex flex-col gap-2 px-2 py-1.5">
                              <p
                                role="status"
                                className="text-2xs text-muted-foreground"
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
                                          remote: remoteId(
                                            source.connection.environmentId,
                                          ),
                                          project: source.project,
                                          ...(label === 'Reconnect' &&
                                          projectPath(source.project)
                                            ? {
                                                path: projectPath(
                                                  source.project,
                                                ),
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
                          )}
                          {sourceRows.length > 0 && (
                            <SidebarMenu className="gap-0">
                              {sourceRows.map((entry) =>
                                row(entry, {
                                  showEnvironment: grouped,
                                  project: compact
                                    ? {
                                        computer,
                                        actions: actions(source),
                                      }
                                    : undefined,
                                }),
                              )}
                            </SidebarMenu>
                          )}
                        </div>
                      ))}
                      {(more > 0 || less) && (
                        <SidebarMenu>
                          <SidebarMenuItem>
                            <Button
                              variant="ghost"
                              size="xs"
                              className="w-full cursor-pointer justify-start pl-7.5"
                              onClick={() => setShowingAll(key, more > 0)}
                            >
                              <span className="text-2xs text-muted-foreground">
                                {more > 0 ? `Show ${more} more` : 'Show less'}
                              </span>
                            </Button>
                          </SidebarMenuItem>
                        </SidebarMenu>
                      )}
                      {rows.length === 0 && !loading && (
                        <p className="px-2 py-2 text-2xs text-muted-foreground">
                          No matching worktrees
                        </p>
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                </SidebarGroup>
              );
            },
          )}
          {!loading && groups.length === 0 && neverRead && (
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
          {!loading && groups.length === 0 && !neverRead && (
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
