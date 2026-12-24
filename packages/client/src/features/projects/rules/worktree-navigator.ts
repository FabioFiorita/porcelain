import type { EnvironmentIcon } from '@porcelain/contracts/access';
import { worktreeLabel, type Project } from './inventory.ts';

export function navigatorGroupsBy<T, Key>(
  entries: readonly T[],
  keyOf: (entry: T) => Key,
): Map<Key, T[]> {
  const groups = new Map<Key, T[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}

export type NavigatorFilter = {
  projects: readonly string[] | undefined;
  environments: readonly string[] | undefined;
};
export const emptyNavigatorFilter: NavigatorFilter = {
  projects: undefined,
  environments: undefined,
};
export function navigatorProjectVisible(
  key: string,
  environmentId: string,
  filter: NavigatorFilter,
) {
  return (
    (filter.projects === undefined || filter.projects.includes(key)) &&
    (filter.environments === undefined ||
      filter.environments.includes(environmentId))
  );
}
export type NavigatorFilterSection = {
  key: 'projects' | 'environments';
  label: string;
  items: readonly {
    id: string;
    label: string;
    icon?: EnvironmentIcon;
    checked: boolean;
    next: readonly string[] | undefined;
  }[];
};
export type NavigatorPullRequest =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | { state: 'none' }
  | {
      state: 'available';
      number: number;
      merged: boolean;
      checks?:
        | { state: 'loading' }
        | { state: 'unavailable' }
        | {
            state: 'available';
            result: 'passed' | 'running' | 'failed' | 'none';
          };
    };
export type NavigatorChanges =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | {
      state: 'available';
      count: number;
    };
export type NavigatorEntry = {
  key: string;
  kind: 'worktree';
  environmentId: string;
  environmentName: string;
  projectId: string;
  projectName: string;
  worktreeId: string | undefined;
  path: string | undefined;
  name: string;
  displayTitle?: string | undefined;
  branch: string;
  main: boolean;
  headCommittedAt?: string;
  detached: boolean;
  available: boolean;
  pullRequest: NavigatorPullRequest;
  changes: NavigatorChanges;
  walkthrough?: Project['worktrees'][number]['walkthrough'];
};
type NavigatorOrder = Pick<
  NavigatorEntry,
  'key' | 'name' | 'main' | 'headCommittedAt'
>;
const PROTOTYPE_FIRST = [
  'access/leaving-ends-access',
  't3-compare/02-review-reading',
];
export function navigatorWorktreeOrder(a: NavigatorOrder, b: NavigatorOrder) {
  const aTouched = a.headCommittedAt;
  const bTouched = b.headCommittedAt;
  return (
    Number(b.main) - Number(a.main) ||
    PROTOTYPE_FIRST.indexOf(b.name) - PROTOTYPE_FIRST.indexOf(a.name) ||
    Number(bTouched !== undefined) - Number(aTouched !== undefined) ||
    (bTouched ?? '').localeCompare(aTouched ?? '') ||
    a.name.localeCompare(b.name) ||
    a.key.localeCompare(b.key)
  );
}
const NAVIGATOR_RECENT_ROWS = 5;
export function navigatorVisibleRows<
  Row extends { key: string; main: boolean },
>(
  rows: readonly Row[],
  options: {
    selectedKey: string | undefined;
    showAll: boolean;
    searching: boolean;
  },
) {
  if (options.searching) return { rows, more: 0, less: false };
  const recent = new Set(
    rows
      .filter((row) => !row.main)
      .slice(0, NAVIGATOR_RECENT_ROWS)
      .map((row) => row.key),
  );
  const collapsed = rows.filter(
    (row) => row.main || recent.has(row.key) || row.key === options.selectedKey,
  );
  const extra = rows.length - collapsed.length;
  return options.showAll
    ? { rows, more: 0, less: extra > 0 }
    : { rows: collapsed, more: extra, less: false };
}
export function navigatorDisplayTitle(worktree: {
  branch?: string | undefined;
  walkthroughTitle?: string | undefined;
  pullRequestTitle?: string | undefined;
}) {
  const title = worktree.walkthroughTitle || worktree.pullRequestTitle;
  return title && title !== worktree.branch ? title : undefined;
}
export function navigatorRowTitle(
  entry: Pick<NavigatorEntry, 'displayTitle' | 'name'> &
    Partial<Pick<NavigatorEntry, 'branch' | 'detached'>>,
) {
  return (
    entry.displayTitle ??
    (entry.detached ? entry.name : entry.branch || entry.name)
  );
}
export function navigatorInventoryEntries(
  project: Project,
  environmentId: string,
  environmentName: string,
): NavigatorEntry[] {
  return project.worktrees
    .map((worktree): NavigatorEntry => {
      const displayTitle = navigatorDisplayTitle(worktree);
      return {
        key: `${environmentId}/${project.id}/${worktree.id}`,
        kind: 'worktree',
        environmentId: environmentId,
        environmentName,
        projectId: project.id,
        projectName: project.name,
        worktreeId: worktree.id,
        path: worktree.path,
        name:
          worktree.branch ??
          worktree.path
            .split(worktree.path.startsWith('/') ? '/' : /[/\\]/)
            .filter(Boolean)
            .at(-1) ??
          worktreeLabel(worktree.branch),
        displayTitle,
        branch: worktreeLabel(worktree.branch),
        main: worktree.main,
        ...(worktree.headCommittedAt
          ? { headCommittedAt: worktree.headCommittedAt }
          : {}),
        ...(worktree.walkthrough ? { walkthrough: worktree.walkthrough } : {}),
        detached: !worktree.branch,
        available: project.available && worktree.available,
        pullRequest: { state: 'loading' },
        changes: {
          state:
            project.available && worktree.available ? 'loading' : 'unavailable',
        },
      };
    })
    .sort(navigatorWorktreeOrder);
}
const KEPT_END = 16;

export function nameEnd(name: string, kept = KEPT_END) {
  const end = name.slice(-kept);
  const at = end.search(/[/_.-]/);
  return at === -1 || at === end.length - 1 ? end : end.slice(at);
}

export function navigatorCardChangesLabel(changes: NavigatorChanges) {
  if (changes.state === 'unavailable') return '—';
  if (changes.state === 'loading' || changes.count === 0) return '';
  return `${changes.count} uncommitted`;
}
export function navigatorChecksLabel(
  checks: Extract<NavigatorPullRequest, { state: 'available' }>['checks'],
) {
  if (!checks) return 'Checks loading';
  if (checks.state !== 'available')
    return checks.state === 'loading' ? 'Checks loading' : 'Checks unavailable';
  const labels = {
    passed: 'Checks passed',
    running: 'Checks running',
    failed: 'Checks failed',
    none: 'No checks',
  };
  return labels[checks.result];
}
export function navigatorEntryLabel(entry: NavigatorEntry) {
  const title = navigatorRowTitle(entry);
  return [
    title,
    entry.branch !== title ? entry.branch : undefined,
    entry.projectName,
    entry.environmentName,
    entry.main ? 'Main worktree' : undefined,
    entry.detached ? entry.path : undefined,
    entry.changes.state === 'available' && entry.changes.count > 0
      ? `${entry.changes.count} uncommitted ${entry.changes.count === 1 ? 'file' : 'files'}`
      : undefined,
    entry.pullRequest.state === 'available'
      ? `Pull request #${entry.pullRequest.number}${entry.pullRequest.merged ? ' merged' : ''}`
      : undefined,
    !entry.available ? 'Unavailable' : undefined,
  ]
    .filter(Boolean)
    .join(', ');
}
export function navigatorEntrySelected(
  entry: NavigatorEntry,
  selection:
    | { kind: 'worktree'; environmentId: string; worktreeId: string }
    | undefined,
) {
  if (!selection || entry.environmentId !== selection.environmentId)
    return false;
  return entry.worktreeId === selection.worktreeId;
}
export function navigatorEntryMatches(entry: NavigatorEntry, query: string) {
  const text = [
    entry.name,
    entry.displayTitle ?? '',
    entry.branch,
    entry.path,
    entry.projectName,
    entry.environmentName,
    entry.pullRequest.state === 'available'
      ? entry.pullRequest.number
      : undefined,
  ]
    .filter((value) => value !== undefined)
    .join(' ')
    .toLocaleLowerCase();
  return query
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => text.includes(term));
}
export function navigatorFilterSections(
  projects: readonly {
    key: string;
    name: string;
    environmentId: string;
    environmentName: string;
    environmentIcon: EnvironmentIcon;
  }[],
  filter: NavigatorFilter,
): NavigatorFilterSection[] {
  const sections = [
    {
      key: 'environments' as const,
      label: 'Computers',
      options: [
        ...new Map(
          projects.map((source) => [
            source.environmentId,
            {
              id: source.environmentId,
              label: source.environmentName,
              icon: source.environmentIcon,
            },
          ]),
        ).values(),
      ],
    },
    {
      key: 'projects' as const,
      label: 'Projects',
      options: projects.map((source) => ({
        id: source.key,
        label: `${source.name}, ${source.environmentName}`,
      })),
    },
  ];
  return sections.map(({ key, label, options }) => {
    const selected = filter[key] ?? options.map((option) => option.id);
    const everything = (next: readonly string[]) =>
      options.every((option) => next.includes(option.id)) ? undefined : next;
    return {
      key,
      label,
      items: options.map((option) => ({
        ...option,
        checked: selected.includes(option.id),
        next: selected.includes(option.id)
          ? selected.filter((value) => value !== option.id)
          : everything([...selected, option.id]),
      })),
    };
  });
}

type NavigatorGroupSlot = {
  key: string;
  members: readonly { key: string }[];
};
export type NavigatorGroupPlace =
  | 'top'
  | { before: string }
  | { after: string };

export function navigatorGroupSlots(
  projects: readonly { key: string; groupKey: string }[],
): NavigatorGroupSlot[] {
  return [...navigatorGroupsBy(projects, (project) => project.groupKey)].map(
    ([key, members]) => ({ key, members }),
  );
}

export function orderNavigatorGroups<Group extends NavigatorGroupSlot>(
  groups: readonly Group[],
  saved: readonly string[],
): Group[] {
  const rank = (group: Group) => {
    const ranks = [group.key, ...group.members.map(({ key }) => key)]
      .map((key) => saved.indexOf(key))
      .filter((index) => index !== -1);
    return ranks.length ? Math.min(...ranks) : saved.length;
  };
  return groups
    .map((group, index) => ({ group, index, rank: rank(group) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ group }) => group);
}

export function movedNavigatorGroupOrder(
  groups: readonly NavigatorGroupSlot[],
  saved: readonly string[],
  key: string,
  place: NavigatorGroupPlace,
): string[] {
  const keys = orderNavigatorGroups(groups, saved)
    .map((group) => group.key)
    .filter((candidate) => candidate !== key);
  const at =
    place === 'top'
      ? 0
      : 'before' in place
        ? keys.indexOf(place.before)
        : keys.indexOf(place.after) + 1;
  keys.splice(Math.max(at, 0), 0, key);
  const known = new Set(
    groups.flatMap((group) => [
      group.key,
      ...group.members.map((member) => member.key),
    ]),
  );
  return [...keys, ...saved.filter((candidate) => !known.has(candidate))];
}

export function navigatorGroupMoves(
  projects: readonly { key: string; groupKey: string }[],
  saved: readonly string[],
  keys: readonly string[],
  index: number,
) {
  const key = keys[index];
  const previous = keys[index - 1];
  const next = keys[index + 1];
  const move = (place: NavigatorGroupPlace) =>
    key === undefined
      ? undefined
      : () =>
          movedNavigatorGroupOrder(
            navigatorGroupSlots(projects),
            saved,
            key,
            place,
          );
  return {
    top: previous === undefined ? undefined : move('top'),
    up: previous === undefined ? undefined : move({ before: previous }),
    down: next === undefined ? undefined : move({ after: next }),
  };
}

export function navigatorFilterState(
  filter: NavigatorFilter,
  sections: readonly NavigatorFilterSection[],
) {
  const only =
    filter.environments?.length === 1 ? filter.environments[0] : undefined;
  return {
    filtered:
      filter.projects !== undefined || filter.environments !== undefined,
    computerName: sections
      .find((section) => section.key === 'environments')
      ?.items.find((item) => item.id === only)?.label,
  };
}
