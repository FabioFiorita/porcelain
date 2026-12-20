import type { EnvironmentIcon } from '@porcelain/contracts/access';
import {
  nameEnd,
  navigatorProjectVisible,
  type NavigatorEntry,
  type NavigatorFilter,
} from './worktree-navigator.ts';

const BRANCH_PREFIXES = [
  'feat',
  'fix',
  'chore',
  'docs',
  'refactor',
  'test',
  'ci',
  'qa',
  'perf',
  'build',
  'style',
];

const ROW_KEPT_END = 10;

export function navigatorBranchParts(name: string) {
  const at = name.indexOf('/');
  const prefix = at === -1 ? '' : name.slice(0, at);
  const parts =
    BRANCH_PREFIXES.includes(prefix) && at < name.length - 1
      ? { prefix: `${prefix}/`, slug: name.slice(at + 1) }
      : { prefix: '', slug: name };
  return { ...parts, end: nameEnd(parts.slug, ROW_KEPT_END) };
}

type ComputerRow = Pick<
  NavigatorEntry,
  'key' | 'environmentId' | 'environmentName' | 'branch' | 'detached'
> & { environmentIcon: EnvironmentIcon };

export type NavigatorGroupComputer = {
  environmentId: string;
  environmentIcon: EnvironmentIcon;
  branches: readonly string[];
};

export function navigatorGroupComputers(
  members: readonly {
    key: string;
    environmentId: string;
    environmentIcon: EnvironmentIcon;
    branches: readonly string[];
  }[],
  filter: NavigatorFilter,
): NavigatorGroupComputer[] {
  const computers = new Map<string, NavigatorGroupComputer>();
  for (const member of members) {
    if (!navigatorProjectVisible(member.key, member.environmentId, filter))
      continue;
    const known = computers.get(member.environmentId);
    computers.set(member.environmentId, {
      environmentId: member.environmentId,
      environmentIcon: member.environmentIcon,
      branches: [...(known?.branches ?? []), ...member.branches],
    });
  }
  return [...computers.values()];
}

export type NavigatorRowComputer =
  | { kind: 'name'; name: string }
  | { kind: 'icon'; name: string; icon: EnvironmentIcon };

export function navigatorRowComputers(
  rows: readonly ComputerRow[],
  options: {
    primaryEnvironmentId: string | undefined;
    computers: readonly NavigatorGroupComputer[];
  },
) {
  const marks = new Map<string, NavigatorRowComputer>();
  if (options.computers.length < 2) return marks;
  const branchComputers = new Map<string, Set<string>>();
  for (const computer of options.computers)
    for (const branch of computer.branches) {
      const seen = branchComputers.get(branch) ?? new Set<string>();
      seen.add(computer.environmentId);
      branchComputers.set(branch, seen);
    }
  const remoteIcons = options.computers
    .filter(
      ({ environmentId }) => environmentId !== options.primaryEnvironmentId,
    )
    .map(({ environmentIcon }) => environmentIcon);
  for (const row of rows) {
    const colliding =
      !row.detached && (branchComputers.get(row.branch)?.size ?? 0) > 1;
    if (colliding) {
      marks.set(row.key, { kind: 'name', name: row.environmentName });
      continue;
    }
    if (row.environmentId === options.primaryEnvironmentId) continue;
    const sharedIcon =
      remoteIcons.filter((icon) => icon === row.environmentIcon).length > 1;
    marks.set(
      row.key,
      sharedIcon
        ? { kind: 'name', name: row.environmentName }
        : {
            kind: 'icon',
            name: row.environmentName,
            icon: row.environmentIcon,
          },
    );
  }
  return marks;
}

export function navigatorGroupSummary(
  rows: readonly Pick<NavigatorEntry, 'changes' | 'pullRequest'>[],
) {
  let changes = 0;
  let failing = false;
  for (const row of rows) {
    if (row.changes.state === 'available') changes += row.changes.count;
    const checks =
      row.pullRequest.state === 'available'
        ? row.pullRequest.checks
        : undefined;
    failing ||= checks?.state === 'available' && checks.result === 'failed';
  }
  return { changes, failing };
}

type NavigatorComputerNotice = {
  environmentId: string;
  name: string;
  state: 'offline' | 'reconnecting';
};

export function navigatorComputerNotices(
  sources: readonly {
    environmentId: string;
    environmentName: string;
    saved: boolean;
  }[],
  reconnecting: string | undefined,
): NavigatorComputerNotice[] {
  const notices = new Map<string, NavigatorComputerNotice>();
  for (const source of sources) {
    const state =
      source.environmentId === reconnecting
        ? 'reconnecting'
        : source.saved
          ? 'offline'
          : undefined;
    if (state && !notices.has(source.environmentId))
      notices.set(source.environmentId, {
        environmentId: source.environmentId,
        name: source.environmentName,
        state,
      });
  }
  return [...notices.values()];
}
