import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { readGitStatus } from '../../changes/queries/changes.ts';
import { changedFileCount } from '../../changes/rules/omitted-changes.ts';
import {
  readProjectPullRequests,
  readProjectPullChecks,
} from './pull-requests.ts';
import {
  navigatorEntryMatches,
  navigatorEntrySelected,
  navigatorGroupsBy,
  navigatorProjectVisible,
  navigatorFilterSections,
  navigatorInventoryEntries,
  navigatorWorktreeOrder,
  navigatorVisibleRows,
  type NavigatorEntry,
} from '../rules/worktree-navigator.ts';
import {
  navigatorGroupComputers,
  navigatorGroupSummary,
} from '../rules/navigator-rows.ts';
import { worktreePullRequest } from '../rules/pull-request.ts';
import type { Project } from '../rules/inventory.ts';
import { worktreeNavigatorState } from '../store/worktree-navigator.ts';
import { readInventory } from './inventory.ts';
import {
  savedWorktreeRows,
  type WorktreeSnapshot,
} from '../rules/worktree-snapshot.ts';
import {
  environmentIcon,
  type EnvironmentIcon,
} from '../../access/rules/environment-icon.ts';

type NavigatorProject = {
  key: string;
  groupKey: string;
  connection: RuntimeConnection;
  project: Project;
  environmentName: string;
  environmentIcon: EnvironmentIcon;
  singleCheckout: boolean;
  expanded: boolean;
  entries: readonly NavigatorEntry[];
  hidden?: readonly NavigatorEntry[];
  saved?: true;
};
type NavigatorSnapshots = Atom.Atom<
  readonly { environmentId: string; snapshot: WorktreeSnapshot }[]
>;
type CompactNavigator = {
  selected: Parameters<typeof navigatorEntrySelected>[1];
};

const readProjectEntries = Atom.family(
  (input: { connection: RuntimeConnection; projectId: string }) =>
    Atom.readable((get) => {
      const inventoryResult = get(readInventory(input.connection));
      const inventory = Option.getOrUndefined(
        AsyncResult.value(inventoryResult),
      );
      const savedProject = inventory?.projects.find(
        (project) => project.id === input.projectId,
      );
      if (!inventory || !savedProject) return [];
      const entries = navigatorInventoryEntries(
        savedProject,
        input.connection.environmentId,
        inventory.environment.name,
      );
      const result = get(readProjectPullRequests(input));
      const answer = Option.getOrUndefined(AsyncResult.value(result));
      const previous = Option.getOrUndefined(
        get.self<readonly NavigatorEntry[]>(),
      );
      for (const entry of entries) {
        if (AsyncResult.isFailure(result) || answer?.kind === 'unavailable') {
          const known = previous?.find(
            (candidate) =>
              candidate.key === entry.key && candidate.branch === entry.branch,
          )?.pullRequest;
          entry.pullRequest =
            known?.state === 'available'
              ? {
                  state: 'available',
                  number: known.number,
                  merged: known.merged,
                }
              : { state: 'unavailable' };
        } else if (answer?.kind === 'available') {
          const pull = worktreePullRequest(answer.pullRequests, entry);
          entry.pullRequest = pull
            ? {
                state: 'available',
                number: pull.number,
                merged: pull.state === 'merged',
              }
            : { state: 'none' };
        }
      }
      return entries;
    }).pipe(Atom.setIdleTTL(0)),
);

export const readMatchingProjectEntries = Atom.family(
  (input: { connection: RuntimeConnection; projectId: string }) =>
    Atom.readable((get) => {
      const { query } = get(worktreeNavigatorState);
      const entries = get(readProjectEntries(input));
      return entries.filter((entry) => navigatorEntryMatches(entry, query));
    }).pipe(Atom.setIdleTTL(0)),
);

function readEntryDetails(
  get: Atom.AtomContext,
  connection: RuntimeConnection,
  entry: NavigatorEntry,
): NavigatorEntry {
  let changes = entry.changes;
  if (entry.available && entry.worktreeId) {
    const status = get(
      readGitStatus({
        connection,
        scope: { projectId: entry.projectId, worktreeId: entry.worktreeId },
      }),
    );
    const answer = Option.getOrUndefined(AsyncResult.value(status));
    changes = answer
      ? { state: 'available', count: changedFileCount(answer) }
      : AsyncResult.isFailure(status)
        ? { state: 'unavailable' }
        : { state: 'loading' };
  }
  const pullRequest = entry.pullRequest;
  if (pullRequest.state !== 'available') return { ...entry, changes };

  const result = get(
    readProjectPullChecks({
      connection,
      projectId: entry.projectId,
      number: pullRequest.number,
    }),
  );
  const value = Option.getOrUndefined(AsyncResult.value(result));
  const checks =
    AsyncResult.isFailure(result) ||
    (value &&
      (value.kind !== 'available' || value.number !== pullRequest.number))
      ? { state: 'unavailable' as const }
      : value?.kind === 'available'
        ? { state: 'available' as const, result: value.checks }
        : { state: 'loading' as const };
  return { ...entry, changes, pullRequest: { ...pullRequest, checks } };
}

function connectionInventories(
  get: Atom.AtomContext,
  connections: readonly RuntimeConnection[],
) {
  const reads = connections.map((connection) => {
    const result = get(readInventory(connection));
    return {
      connection,
      result,
      inventory: Option.getOrUndefined(AsyncResult.value(result)),
    };
  });
  return {
    reads,
    loading: reads.some(({ result }) => AsyncResult.isInitial(result)),
    neverRead: reads.some(
      ({ result, inventory }) =>
        AsyncResult.isFailure(result) && inventory === undefined,
    ),
  };
}

export const readWorktreeEntries = Atom.family(
  (connections: readonly RuntimeConnection[]) =>
    Atom.readable((get) =>
      connectionInventories(get, connections).reads.flatMap(
        ({ connection, inventory }) =>
          inventory?.projects.flatMap((project) =>
            navigatorInventoryEntries(
              project,
              connection.environmentId,
              inventory.environment.name,
            ),
          ) ?? [],
      ),
    ).pipe(Atom.setIdleTTL(0)),
);

function savedProjects(
  connection: RuntimeConnection,
  snapshot: WorktreeSnapshot,
  state: Atom.Type<typeof worktreeNavigatorState>,
): NavigatorProject[] {
  const environmentId = connection.environmentId;
  const rows = savedWorktreeRows(
    snapshot,
    environmentId,
    state.query,
    state.filter,
  );
  return [
    ...new Map(snapshot.rows.map((row) => [row.projectId, row])).values(),
  ].map(({ projectId: id, projectName: name, repositoryKey }) => {
    const key = `${environmentId}/${id}`;
    const expanded =
      state.query.trim().length > 0 || state.expanded[key] !== false;
    return {
      key,
      groupKey: key,
      connection,
      project: {
        id,
        name,
        available: false,
        worktrees: [],
        ...(repositoryKey ? { repositoryKey } : {}),
      },
      environmentName: snapshot.computerName,
      environmentIcon: environmentIcon(snapshot),
      singleCheckout: false,
      expanded,
      entries: rows.filter((row) => row.projectId === id),
      saved: true,
    };
  });
}

function navigator(
  connections: readonly RuntimeConnection[],
  snapshots?: NavigatorSnapshots,
  expandSingleCheckout = false,
  groupRepositories = false,
  compact?: CompactNavigator,
  summarizeCollapsed = false,
) {
  return Atom.readable((get) => {
    const state = get(worktreeNavigatorState);
    const query = state.query;
    const all: NavigatorProject[] = [];
    const inventories = connectionInventories(get, connections);
    const saved = snapshots ? get(snapshots) : [];
    let loadingWithoutSavedRows = false;
    for (const { connection, inventory, result } of inventories.reads) {
      if (!inventory) {
        const record = saved.find(
          (entry) => entry.environmentId === connection.environmentId,
        );
        loadingWithoutSavedRows ||=
          AsyncResult.isInitial(result) && !record?.snapshot.rows.length;
        if (record)
          all.push(...savedProjects(connection, record.snapshot, state));
        continue;
      }
      for (const project of inventory.projects) {
        const key = `${connection.environmentId}/${project.id}`;
        const checkout = project.worktrees[0];
        const singleCheckout =
          project.available &&
          project.worktrees.length === 1 &&
          checkout?.main === true &&
          checkout.available;
        all.push({
          key,
          groupKey: key,
          connection,
          project,
          environmentName: inventory.environment.name,
          environmentIcon: environmentIcon(inventory.environment),
          singleCheckout,
          expanded:
            (expandSingleCheckout && singleCheckout) ||
            query.trim().length > 0 ||
            state.expanded[key] !== false,
          entries: [],
        });
      }
    }
    all.sort(
      (a, b) =>
        a.project.name.localeCompare(b.project.name) ||
        a.environmentName.localeCompare(b.environmentName) ||
        a.key.localeCompare(b.key),
    );
    if (groupRepositories) {
      const copies = navigatorGroupsBy(
        all,
        ({ project }) => project.repositoryKey,
      );
      for (const [repositoryKey, members] of copies) {
        if (
          !repositoryKey ||
          members.length < 2 ||
          new Set(members.map(({ connection }) => connection.environmentId))
            .size !== members.length
        )
          continue;
        const groupKey = `repository:${repositoryKey}`;
        for (const member of members) {
          member.groupKey = groupKey;
          member.expanded =
            query.trim().length > 0 || state.expanded[groupKey] !== false;
        }
      }
    }
    const filters = navigatorFilterSections(
      all.map((source) => ({
        key: source.key,
        name: source.project.name,
        environmentId: source.connection.environmentId,
        environmentName: source.environmentName,
        environmentIcon: source.environmentIcon,
      })),
      state.filter,
    );
    const projects: NavigatorProject[] = [];
    for (const source of all) {
      if (
        !navigatorProjectVisible(
          source.key,
          source.connection.environmentId,
          state.filter,
        )
      )
        continue;
      if (!source.expanded) {
        const hidden = !summarizeCollapsed
          ? []
          : source.saved
            ? source.entries
            : get(
                readMatchingProjectEntries({
                  connection: source.connection,
                  projectId: source.project.id,
                }),
              );
        projects.push({ ...source, entries: [], hidden });
        continue;
      }
      if (source.saved) {
        if (source.entries.length || !query.trim()) projects.push(source);
        continue;
      }
      const input = {
        connection: source.connection,
        projectId: source.project.id,
      };
      const entries = get(readMatchingProjectEntries(input));
      if (entries.length === 0 && query.trim()) continue;
      projects.push({ ...source, entries });
    }
    const members = navigatorGroupsBy(all, (source) => source.groupKey);
    const details = new Map<string, NavigatorEntry>();
    const groups = [
      ...navigatorGroupsBy(projects, (source) => source.groupKey),
    ].map(([key, sources]) => {
      const rows = sources
        .flatMap((source) =>
          source.entries.map((entry) => ({ ...entry, source })),
        )
        .sort(navigatorWorktreeOrder);
      const shown = compact
        ? navigatorVisibleRows(rows, {
            selectedKey: rows.find((entry) =>
              navigatorEntrySelected(entry, compact.selected),
            )?.key,
            showAll: state.showingAll[key] === true,
            searching: query.trim().length > 0,
          })
        : { rows, more: 0, less: false };
      const hidden = sources
        .flatMap((source) =>
          (source.hidden ?? []).map((entry) => ({ ...entry, source })),
        )
        .sort(navigatorWorktreeOrder);
      const summarized = compact
        ? navigatorVisibleRows(hidden, {
            selectedKey: hidden.find((entry) =>
              navigatorEntrySelected(entry, compact.selected),
            )?.key,
            showAll: state.showingAll[key] === true,
            searching: false,
          }).rows
        : hidden;
      const summary = hidden.length
        ? navigatorGroupSummary(
            summarized.map(({ source, ...entry }) =>
              source.saved
                ? entry
                : readEntryDetails(get, source.connection, entry),
            ),
          )
        : undefined;
      const computers = navigatorGroupComputers(
        (members.get(key) ?? sources).map((member) => ({
          key: member.key,
          environmentId: member.connection.environmentId,
        })),
        state.filter,
      );
      return {
        key,
        sources,
        members: members.get(key) ?? sources,
        computers,
        summary,
        more: shown.more,
        less: shown.less,
        rows: shown.rows.map((row) => {
          const { source, ...entry } = row;
          if (source.saved) return row;
          const detail = readEntryDetails(get, source.connection, entry);
          details.set(entry.key, detail);
          return { ...detail, source };
        }),
      };
    });
    return {
      projects: projects.map((source) => ({
        ...source,
        entries: source.entries.map((entry) => details.get(entry.key) ?? entry),
      })),
      allProjects: all,
      groups,
      filters,
      loading: inventories.loading,
      loadingWithoutSavedRows,
      neverRead: inventories.neverRead,
    };
  });
}

export const readWorktreeNavigator = Atom.family(
  (connections: readonly RuntimeConnection[]) => navigator(connections),
);

export const readWorktreeNavigatorWithSnapshots = Atom.family(
  ({
    connections,
    snapshots,
    expandSingleCheckout,
    groupRepositories,
    compact,
    summarizeCollapsed,
  }: {
    connections: readonly RuntimeConnection[];
    snapshots: NavigatorSnapshots;
    expandSingleCheckout?: boolean;
    groupRepositories?: boolean;
    compact?: CompactNavigator;
    summarizeCollapsed?: boolean;
  }) =>
    navigator(
      connections,
      snapshots,
      expandSingleCheckout,
      groupRepositories,
      compact,
      summarizeCollapsed,
    ),
);
