import { useState, type ComponentRef, type ReactNode } from 'react';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  connectionErrorMessage,
  type EnvironmentIcon,
} from '@porcelain/client/access/rules';
import {
  DemoControls,
  useEnvironments,
  useEnvironmentStorageStatus,
} from '../../access';
import { ScrollView, type TextInput } from 'react-native';
import { Input } from '../../../components/ui/input';
import { useScrollReveal } from '../../../components/ui/scroll-reveal';
import { useRouter } from 'expo-router';
import { useAtomRef, useAtomValue, useAtomSet } from '@effect/atom-react';
import {
  readWorktreeNavigatorWithSnapshots,
  refreshWorktreeNavigator,
} from '@porcelain/client/projects';
import {
  emptyNavigatorFilter,
  navigatorComputerNotices,
  navigatorComputerSections,
  navigatorEntrySelected,
  navigatorFilterState,
  navigatorGroupMoves,
  orderNavigatorGroups,
  type NavigatorEntry,
} from '@porcelain/client/projects/rules';
import { remoteConnectionState } from '../../../shared/application/store';
import {
  mobileWorktreeLayout,
  startMobileNavigation,
} from '../../../shared/application/mobile-timing';
import { useListCursor } from '../../../shared/application/key-commands';
import { IconButton } from '../../../components/ui/icon-button';
import { ButtonSurface } from '../../../components/ui/button-surface';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Empty } from '../../../components/ui/empty';
import { ErrorState } from '../../../components/ui/error-state';
import type { IconName } from '../../../components/ui/icon';
import { NavigatorFilterMenu } from './navigator-filter';
import { Spinner } from '../../../components/ui/spinner';
import { StatusDot } from '../../../components/ui/status-dot';
import { Text } from '../../../components/ui/text';
import { usePreferences } from '../../preferences';
import { useWorkspacePickerModel } from './workspace-picker-model';
import { useOpenComputers } from './open-computers';
import { useWorktreeNavigator } from '../store';
import { useOpenPullRequest } from './open-pull-request';
import { useWorktreeDrawer } from './worktree-drawer';
import { PickerNotices } from './picker-notices';
import { useCopyPath } from '../commands/clipboard';
import { ProjectActions, type ProjectOrderActions } from './project-actions';
import { NavigatorProjectHeader } from './navigator-project-header';
import { NavigatorPullRequestsRow } from './navigator-pull-requests-row';
import { NavigatorWorktreeRow } from './navigator-worktree-row';
import { savedWorktrees } from '../queries/worktree-snapshot';

const environmentGlyphs: Record<EnvironmentIcon, IconName> = {
  desktop: 'environments',
  laptop: 'laptop',
  server: 'server',
  cloud: 'cloud',
};

export function WorktreeNavigator({
  onOpenWorktree,
}: {
  onOpenWorktree: (entry: NavigatorEntry) => void;
}) {
  const { picker, checkout, initializing, reading } = useWorkspacePickerModel();
  const remotes = useAtomRef(remoteConnectionState);
  const connections = remotes.map((entry) => entry.connection);
  const { loading, loadingWithoutSavedRows, groups, allProjects, filters } =
    useAtomValue(
      readWorktreeNavigatorWithSnapshots({
        connections,
        snapshots: savedWorktrees(remotes),
        expandSingleCheckout: true,
        groupRepositories: true,
        summarizeCollapsed: true,
      }),
    );
  const { preferences, setPreferences } = usePreferences();
  const retry = useAtomSet(refreshWorktreeNavigator(connections));
  const clipboard = useCopyPath();
  const router = useRouter();
  const { query, setQuery, filter, setFilter, setExpanded } =
    useWorktreeNavigator();
  const openPullRequest = useOpenPullRequest();
  const drawer = useWorktreeDrawer();
  const openComputers = useOpenComputers();
  const paired = useEnvironments();
  const storage = useEnvironmentStorageStatus();
  const selection = checkout;
  const worktreeMenu = (entry: NavigatorEntry) => {
    const worktreeId = entry.worktreeId;
    if (!worktreeId) return [];
    const openAction = (kind: 'switch' | 'delete') =>
      router.navigate({
        pathname: '/worktree-actions',
        params: { environmentId: entry.environmentId, worktreeId, kind },
      });
    const path = entry.path;
    return [
      ...(entry.available &&
      entry.kind === 'worktree' &&
      entry.changes.state === 'unavailable'
        ? [
            {
              id: 'retry-changes',
              label: 'Retry changes',
              onPress: () => retry({ environmentId: entry.environmentId }),
            },
          ]
        : []),
      ...(path
        ? [
            {
              id: 'copy-path',
              label: 'Copy worktree path',
              disabled: clipboard.result.waiting,
              onPress: () => clipboard.copy(path),
            },
          ]
        : []),
      {
        id: 'switch-branch',
        label: 'Switch branch',
        disabled: !entry.available,
        onPress: () => openAction('switch'),
      },
      ...(entry.main
        ? []
        : [
            {
              id: 'delete',
              label: 'Delete',
              destructive: true,
              onPress: () => openAction('delete'),
            },
          ]),
    ];
  };
  const open = (entry: NavigatorEntry) => {
    if (entry.kind === 'worktree' && entry.available && entry.worktreeId) {
      startMobileNavigation('changes');
      picker.onWorktree(
        entry.environmentId,
        entry.projectId,
        entry.worktreeId,
        () => onOpenWorktree(entry),
      );
    }
  };
  const [searchInput] = useState(() => ({
    current: null as ComponentRef<typeof TextInput> | null,
  }));
  const projectActions = (
    source: (typeof allProjects)[number],
    computer: boolean,
    order: ProjectOrderActions | undefined,
  ) => {
    if (source.saved)
      return (
        <IconButton
          key={source.key}
          icon={computer ? environmentGlyphs[source.environmentIcon] : 'more'}
          disabled
          onPress={() => undefined}
          accessibilityLabel={`Project actions: ${source.project.name} · ${source.environmentName}`}
        />
      );
    return (
      <ProjectActions
        key={source.key}
        connection={source.connection}
        project={source.project}
        environmentName={source.environmentName}
        {...(computer
          ? { environmentIcon: environmentGlyphs[source.environmentIcon] }
          : {})}
        order={order}
        onCopy={clipboard.copy}
      />
    );
  };
  const { filtered, computerName } = navigatorFilterState(filter, filters);
  const notices = navigatorComputerNotices(allProjects, undefined);
  const ordered = orderNavigatorGroups(groups, preferences.projectOrder).map(
    (group) => ({
      ...group,
      sections: navigatorComputerSections(
        group.rows,
        group.computers,
        connections[0]?.environmentId,
      ),
    }),
  );
  const orderKeys = ordered.map((group) => group.key);
  const orderActions = (index: number): ProjectOrderActions | undefined => {
    if (ordered.length < 2) return undefined;
    const moves = navigatorGroupMoves(
      allProjects,
      preferences.projectOrder,
      orderKeys,
      index,
    );
    const save = (order: (() => string[]) | undefined) =>
      order && (() => setPreferences({ projectOrder: order() }));
    return { top: save(moves.top), up: save(moves.up), down: save(moves.down) };
  };
  const entries = ordered.flatMap(({ sections }) =>
    sections.flatMap(({ rows }) => rows),
  );
  const visibleEntries = entries.filter(({ source }) => !source.saved);
  const firstSaved = entries.find(({ source }) => source.saved)?.key;
  const reveal = useScrollReveal();
  const cursor = useListCursor({
    rows: visibleEntries,
    selected: visibleEntries.find((entry) =>
      navigatorEntrySelected(entry, selection),
    )?.key,
    onOpen: (key) => {
      const entry = visibleEntries.find((candidate) => candidate.key === key);
      if (entry && !picker.disabled) open(entry);
    },
    onSearch: () => searchInput.current?.focus(),
  });
  const row = (entry: (typeof entries)[number], compact: ReactNode) => {
    const { source } = entry;
    const review =
      entry.pullRequest.state === 'available' ? entry.pullRequest : undefined;
    const firstVisible = source.saved ? firstSaved : visibleEntries[0]?.key;
    const timing =
      entry.key === firstVisible
        ? mobileWorktreeLayout(source.saved === true)
        : undefined;
    return (
      <Box
        key={timing ? `${entry.key}/${timing.name}` : entry.key}
        collapsable={false}
        onLayout={timing?.onLayout}
        {...(cursor.highlighted === entry.key ? { ref: reveal.row } : {})}
      >
        <NavigatorWorktreeRow
          entry={entry}
          saved={source.saved === true}
          project={compact ? { actions: compact } : undefined}
          selected={navigatorEntrySelected(entry, selection)}
          highlighted={cursor.highlighted === entry.key}
          disabled={picker.disabled}
          actions={source.saved ? [] : worktreeMenu(entry)}
          onOpen={() => {
            cursor.claim();
            open(entry);
          }}
          onOpenPullRequest={
            review
              ? () => {
                  drawer.close();
                  openPullRequest({
                    environmentId: entry.environmentId,
                    number: review.number,
                    projectId: entry.projectId,
                  });
                }
              : undefined
          }
        />
      </Box>
    );
  };
  if (storage.status === 'ready' && paired.length === 0)
    return (
      <ScrollView
        className="flex-1"
        testID="worktree-navigator"
        contentInsetAdjustmentBehavior="automatic"
      >
        <Box paddingX={4} paddingY={3} gap={2}>
          <Text variant="secondary" tone="muted">
            No computers paired
          </Text>
          <Box className="items-start">
            <Button
              label="Add computer"
              variant="tonal"
              onPress={openComputers}
            />
          </Box>
          <DemoControls />
        </Box>
      </ScrollView>
    );
  return (
    <Box className="flex-1" testID="worktree-navigator" collapsable={false}>
      <ScrollView
        {...reveal.scroller}
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        accessibilityLabel="Worktrees by project"
        contentContainerClassName="gap-3 px-3 pb-6"
      >
        <Box className="flex-row items-center" gap={1}>
          <Box className="min-w-0 flex-1">
            <Input
              ref={searchInput}
              accessibilityLabel="Search worktrees"
              placeholder={
                computerName ? `Search on ${computerName}` : 'Search worktrees'
              }
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          </Box>
          <NavigatorFilterMenu
            label={
              computerName
                ? `Filter worktrees · ${computerName}`
                : 'Filter worktrees'
            }
            sections={filters}
            filtered={filtered}
            onChange={(key, next) => setFilter({ ...filter, [key]: next })}
            onClear={() => setFilter(emptyNavigatorFilter)}
          />
        </Box>
        {loadingWithoutSavedRows ||
        (initializing && allProjects.length === 0) ? (
          <Spinner />
        ) : null}
        {ordered.map(({ key, members, sections, summary }, index) => {
          const heading = members[0];
          if (!heading) return null;
          const grouped = key !== heading.key;
          const compact = !grouped && heading.singleCheckout;
          const order = orderActions(index);
          const actions = grouped
            ? members.map((source) => projectActions(source, true, order))
            : projectActions(heading, false, order);
          return (
            <Box key={key} gap={0.5}>
              {!compact && (
                <NavigatorProjectHeader
                  name={heading.project.name}
                  identity={
                    grouped
                      ? heading.project.name
                      : `${heading.project.name} · ${heading.environmentName}`
                  }
                  expanded={heading.expanded}
                  summary={summary}
                  actions={actions}
                  onToggle={() => setExpanded(key, !heading.expanded)}
                />
              )}
              {sections.map((section) => {
                const source = section.rows[0]?.source;
                return (
                  source && (
                    <Box key={section.label ?? key} gap={0.5}>
                      {section.label ? (
                        <Text
                          variant="caption"
                          weight="medium"
                          tone="muted"
                          numberOfLines={1}
                          className="px-3 pt-1"
                        >
                          {section.label}
                        </Text>
                      ) : null}
                      {section.rows.map((entry) =>
                        row(entry, compact ? actions : undefined),
                      )}
                      {source.project.available && !query.trim() ? (
                        <NavigatorPullRequestsRow
                          connection={source.connection}
                          project={source.project}
                          environmentName={source.environmentName}
                        />
                      ) : null}
                    </Box>
                  )
                );
              })}
            </Box>
          );
        })}
        {!initializing &&
        !loading &&
        picker.messages.length === 0 &&
        groups.length === 0 ? (
          <Empty title="No matching worktrees" />
        ) : null}
        <PickerNotices
          messages={picker.messages}
          error={picker.error}
          onRead={picker.onRead}
          reading={reading}
        />
        {picker.canReadInventory ? (
          <Button
            label="Read projects again"
            variant="tonal"
            pending={reading || loading}
            onPress={() => retry(undefined)}
          />
        ) : null}
      </ScrollView>
      {notices.length > 0 ? (
        <Box className="flex-row flex-wrap px-3" gap={1}>
          {notices.map((notice) => (
            <ButtonSurface
              key={notice.environmentId}
              variant="plain"
              size="sm"
              accessibilityLabel={`${notice.name} ${notice.state}. Manage computers`}
              onPress={openComputers}
            >
              <StatusDot
                label={notice.state}
                tone={notice.state === 'reconnecting' ? 'warning' : 'muted'}
              />
              <Text
                accessible={false}
                variant="secondary"
                tone="muted"
                numberOfLines={1}
                className="shrink"
              >
                {`${notice.name} ${notice.state}`}
              </Text>
            </ButtonSurface>
          ))}
        </Box>
      ) : null}
      {AsyncResult.isFailure(clipboard.result) && (
        <ErrorState
          message={connectionErrorMessage(Cause.squash(clipboard.result.cause))}
        />
      )}
    </Box>
  );
}
