import { InspectionLimitError } from '../../shared/errors/inspection-limit-error.ts';
import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import type { GitDiffResult } from '../dtos/git-diff.ts';
import type { GitOrdinaryChange } from '../dtos/git-status.ts';
import type { EffectCheckoutSession } from '../interfaces/git-session.ts';
import { diffKey, parseDiff } from '../parsers/parse-diff.ts';
import { sessionConversionFilters } from './check-conversion-filters.ts';
import { runInspection } from './run-inspection.ts';

type DiffComparison =
  | { kind: 'staged' }
  | { kind: 'unstaged' }
  | { kind: 'commit'; oid: string; parent: number }
  | { kind: 'range'; from: string; to: string };

type Sections = Map<string, GitDiffResult>;

const OVER_LIMIT: GitDiffResult = { kind: 'omitted', reason: 'size-limit' };
const ONLY_WHITESPACE: GitDiffResult = {
  kind: 'omitted',
  reason: 'only-whitespace',
};

export type PathGroup = string | readonly string[];

export const readDiff = Effect.fn('Git.readDiff')(function* (
  session: EffectCheckoutSession,
  change: GitOrdinaryChange,
  limits: GitLimits,
) {
  return diffFor(change, yield* readScopes(session, [change], limits));
});

export const readDiffs = Effect.fn('Git.readDiffs')(function* (
  session: EffectCheckoutSession,
  changes: readonly GitOrdinaryChange[],
  limits: GitLimits,
  hideWhitespace: boolean = false,
) {
  const scopes = yield* readScopes(session, changes, limits, hideWhitespace);
  return changes.map((change) => diffFor(change, scopes));
});

export const readCommitDiffsEffect = Effect.fn('Git.readCommitDiffs')(
  function* (
    checkout: string,
    oid: string,
    parent: number,
    paths: readonly PathGroup[],
    limits: GitLimits,
    hideWhitespace: boolean = false,
  ) {
    return yield* readSections(
      checkout,
      { kind: 'commit', oid, parent },
      paths,
      [],
      limits,
      hideWhitespace,
    );
  },
);

export const readRangeDiffsEffect = Effect.fn('Git.readRangeDiffs')(function* (
  checkout: string,
  from: string,
  to: string,
  paths: readonly PathGroup[],
  limits: GitLimits,
  hideWhitespace: boolean = false,
) {
  return yield* readSections(
    checkout,
    { kind: 'range', from, to },
    paths,
    [],
    limits,
    hideWhitespace,
  );
});

const readScopes = Effect.fn('Git.readScopes')(function* (
  session: EffectCheckoutSession,
  changes: readonly GitOrdinaryChange[],
  limits: GitLimits,
  hideWhitespace: boolean = false,
) {
  const wanted = (scope: GitOrdinaryChange['scope']) =>
    changes.filter((change) => change.supported && change.scope === scope);
  const staged = wanted('staged');
  const unstaged = wanted('unstaged');
  const filters =
    unstaged.length > 0 ? yield* sessionConversionFilters(session, limits) : [];
  return {
    staged:
      staged.length > 0
        ? yield* readSections(
            session.path,
            { kind: 'staged' },
            staged.map(changePaths),
            [],
            limits,
            hideWhitespace,
          )
        : new Map<string, GitDiffResult>(),
    unstaged:
      unstaged.length > 0
        ? yield* readSections(
            session.path,
            { kind: 'unstaged' },
            unstaged.map(changePaths),
            filters,
            limits,
            hideWhitespace,
          )
        : new Map<string, GitDiffResult>(),
  };
});

function diffFor(
  change: GitOrdinaryChange,
  scopes: Record<GitOrdinaryChange['scope'], Sections>,
): GitDiffResult {
  if (!change.supported)
    return { kind: 'omitted', reason: 'unsupported-submodule' };
  return (
    scopes[change.scope].get(diffKey([change.oldPath, change.newPath])) ?? {
      kind: 'metadata-only',
      patch: '',
    }
  );
}

function changePaths(change: GitOrdinaryChange): string[] {
  return [change.oldPath, change.newPath].filter(
    (path): path is string => path !== null,
  );
}

const readSections = Effect.fn('Git.readSections')(function* (
  checkout: string,
  comparison: DiffComparison,
  paths: readonly PathGroup[],
  config: readonly string[],
  limits: GitLimits,
  hideWhitespace: boolean,
) {
  const groups = paths.map((group) =>
    typeof group === 'string' ? [group] : [...new Set(group)],
  );
  const alone = yield* readGroups(
    checkout,
    comparison,
    groups.filter((group) => group.length === 1),
    false,
    config,
    limits,
    hideWhitespace,
  );
  const paired = yield* readGroups(
    checkout,
    comparison,
    groups.filter((group) => group.length > 1),
    true,
    config,
    limits,
    hideWhitespace,
  );
  return new Map([
    ...(hideWhitespace
      ? groups.map((group) => [diffKey(group), ONLY_WHITESPACE] as const)
      : []),
    ...alone,
    ...paired,
  ]);
});

const readGroups = Effect.fn('Git.readGroups')(function* (
  checkout: string,
  comparison: DiffComparison,
  groups: readonly (readonly string[])[],
  renames: boolean,
  config: readonly string[],
  limits: GitLimits,
  hideWhitespace: boolean,
) {
  const sections: Sections = new Map();
  const waiting = groups.length > 0 ? [groups] : [];
  let room = limits.inspection.diffBatchBytes;
  for (let batch = waiting.shift(); batch; batch = waiting.shift()) {
    const read = yield* readPaths(
      checkout,
      comparison,
      batch.flat(),
      renames,
      config,
      limits,
      hideWhitespace,
    );
    if (read === undefined && batch.length > 1) {
      const half = Math.ceil(batch.length / 2);
      waiting.unshift(batch.slice(0, half), batch.slice(half));
      continue;
    }
    if (read === undefined) sections.set(diffKey(batch.flat()), OVER_LIMIT);
    for (const [key, section] of read ?? []) {
      const size = 'patch' in section ? Buffer.byteLength(section.patch) : 0;
      sections.set(key, size > room ? OVER_LIMIT : section);
      if (size <= room) room -= size;
    }
  }
  return sections;
});

const readPaths = Effect.fn('Git.readPaths')(function* (
  checkout: string,
  comparison: DiffComparison,
  paths: readonly string[],
  renames: boolean,
  config: readonly string[],
  limits: GitLimits,
  hideWhitespace: boolean,
) {
  const pathspecs = [...new Set(paths)].map((path) => `:(top,literal)${path}`);
  const output = yield* runInspection(
    checkout,
    diffArguments(comparison, pathspecs, renames, limits, hideWhitespace),
    limits,
    { maxBytes: limits.inspection.diffBatchBytes, config },
  ).pipe(
    Effect.catchIf(
      (error): error is InspectionLimitError =>
        error instanceof InspectionLimitError,
      () => Effect.succeed(undefined),
    ),
  );
  return output === undefined
    ? undefined
    : yield* parseDiff(output, limits, hideWhitespace);
});

function diffArguments(
  comparison: DiffComparison,
  pathspecs: readonly string[],
  renames: boolean,
  limits: GitLimits,
  hideWhitespace: boolean,
): string[] {
  return [
    ...(comparison.kind === 'commit'
      ? [
          'diff-tree',
          '--no-commit-id',
          '-r',
          ...(comparison.parent === 1
            ? ['--root', '--diff-merges=first-parent']
            : []),
        ]
      : comparison.kind === 'range'
        ? ['diff-tree', '--no-commit-id', '-r']
        : ['diff', ...(comparison.kind === 'staged' ? ['--cached'] : [])]),
    '--no-ext-diff',
    '--no-textconv',
    '--no-color',
    '--full-index',
    renames
      ? `--find-renames=${limits.renames.similarityPercent}%`
      : '--no-renames',
    '--diff-algorithm=myers',
    '--indent-heuristic',
    ...(hideWhitespace ? ['--ignore-all-space'] : []),
    `--unified=${limits.inspection.contextLines}`,
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--no-relative',
    '--raw',
    '-z',
    '--patch',
    ...(comparison.kind === 'commit'
      ? comparison.parent === 1
        ? [comparison.oid]
        : [`${comparison.oid}^${comparison.parent}`, comparison.oid]
      : comparison.kind === 'range'
        ? [comparison.from, comparison.to]
        : []),
    '--',
    ...pathspecs,
  ];
}
