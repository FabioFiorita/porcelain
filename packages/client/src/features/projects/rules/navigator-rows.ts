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

export function navigatorGroupComputers(
  members: readonly { key: string; environmentId: string }[],
  filter: NavigatorFilter,
) {
  const computers = new Set<string>();
  for (const member of members)
    if (navigatorProjectVisible(member.key, member.environmentId, filter))
      computers.add(member.environmentId);
  return [...computers];
}

export function navigatorComputerSections<
  Row extends Pick<NavigatorEntry, 'environmentId' | 'environmentName'>,
>(
  rows: readonly Row[],
  computers: readonly string[],
  primaryEnvironmentId?: string,
) {
  if (computers.length < 2) return [{ label: undefined, rows }];
  const sections = new Map<string, { label: string; rows: Row[] }>();
  for (const row of rows) {
    const section = sections.get(row.environmentId) ?? {
      label: row.environmentName,
      rows: [],
    };
    section.rows.push(row);
    sections.set(row.environmentId, section);
  }
  return [...sections]
    .sort(
      ([left, a], [right, b]) =>
        Number(right === primaryEnvironmentId) -
          Number(left === primaryEnvironmentId) ||
        a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }) ||
        left.localeCompare(right),
    )
    .map(([, section]) => section);
}

type NavigatorSubtitlePart =
  | { kind: 'title'; text: string }
  | { kind: 'changes'; text: string }
  | {
      kind: 'pull-request';
      text: string;
      number: number;
      failed: boolean;
      merged: boolean;
    };

export function navigatorUncommittedLabel(count: number) {
  return `${count} uncommitted`;
}

export function navigatorWalkthroughState(
  entry: Pick<NavigatorEntry, 'walkthrough'>,
) {
  const { walkthrough } = entry;
  if (!walkthrough) return undefined;
  const { state, opened, openCalls } = walkthrough;
  if (state === 'writing')
    return { kind: state, text: 'Writing', label: 'Writing walkthrough' };
  if (!opened)
    return state === 'failed'
      ? { kind: state, text: 'Failed', label: 'Walkthrough failed' }
      : { kind: 'new' as const, text: 'New', label: 'New walkthrough' };
  if (openCalls === 0) return undefined;
  const text = `${openCalls} ${openCalls === 1 ? 'call' : 'calls'}`;
  return { kind: 'calls' as const, text, label: `${text} to make` };
}

export function navigatorRowSummary(
  entry: Pick<NavigatorEntry, 'changes'>,
  options: { compact: boolean; age: string | undefined },
) {
  const { age } = options;
  if (!options.compact) return age ?? '';
  const changes =
    entry.changes.state === 'available' && entry.changes.count > 0
      ? navigatorUncommittedLabel(entry.changes.count)
      : undefined;
  return [changes, age].filter(Boolean).join(' · ');
}

export function navigatorRowSubtitle(
  entry: Pick<NavigatorEntry, 'displayTitle' | 'changes' | 'pullRequest'>,
  options: { compact: boolean } = { compact: false },
): NavigatorSubtitlePart[] {
  const parts: NavigatorSubtitlePart[] = [];
  if (entry.displayTitle)
    parts.push({ kind: 'title', text: entry.displayTitle });
  const review =
    entry.pullRequest.state === 'available' ? entry.pullRequest : undefined;
  const failed =
    review?.checks?.state === 'available' && review.checks.result === 'failed';
  const pullRequest = review && {
    kind: 'pull-request' as const,
    number: review.number,
    failed,
    merged: review.merged,
    text: `#${review.number}${failed ? ' failing' : review.merged ? ' merged' : ''}`,
  };
  if (pullRequest?.failed) parts.push(pullRequest);
  if (
    !options.compact &&
    entry.changes.state === 'available' &&
    entry.changes.count > 0
  )
    parts.push({
      kind: 'changes',
      text: navigatorUncommittedLabel(entry.changes.count),
    });
  if (pullRequest && !pullRequest.failed) parts.push(pullRequest);
  return parts;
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
    connection: { environmentId: string };
    environmentName: string;
    saved?: boolean | undefined;
  }[],
  reconnecting: string | undefined,
): NavigatorComputerNotice[] {
  const notices = new Map<string, NavigatorComputerNotice>();
  for (const source of sources) {
    const { environmentId } = source.connection;
    const state =
      environmentId === reconnecting
        ? 'reconnecting'
        : source.saved
          ? 'offline'
          : undefined;
    if (state && !notices.has(environmentId))
      notices.set(environmentId, {
        environmentId,
        name: source.environmentName,
        state,
      });
  }
  return [...notices.values()];
}
