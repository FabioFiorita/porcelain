import type { ReviewComparison } from '../../../shared/rules/review-comparison';
import { useAtomValue, useAtomRefresh } from '@effect/atom-react';
import { Atom, AsyncResult } from 'effect/reactivity';
import type { RuntimeConnection } from '@porcelain/client/transport';
import { keepLoadedChunk } from '../rules/diff-page';
import {
  readChanges,
  readBranchChanges,
  readBranchDiffs,
  readChangeDiffWindow,
} from '@porcelain/client/changes';
import {
  selectionKey,
  type DiffContent,
} from '@porcelain/client/changes/rules';
import { Option } from 'effect';
import { useState } from 'react';
import { retainedResult } from '../rules/retained-result';
import { changeEntries } from '../rules/changes-page';
import { readReviewedFiles } from '@porcelain/client/changes';
import { WORKTREE_RANGE } from '@porcelain/client/changes/rules';
import type { Workspace } from '../../projects/index';
import { usePullRequestBase } from './pull-request-base';
import {
  snapshotChangeMarks,
  fileReviewLabels,
  reviewRange,
  type ReviewSnapshot,
} from '../rules/comparison';

type ReviewWorkspace = {
  connection: RuntimeConnection;
  scope: Workspace['scope'];
};

const snapshots = Atom.family(
  ({
    workspace,
    comparison,
  }: {
    workspace: ReviewWorkspace;
    comparison: ReviewComparison;
  }) => {
    const input = { connection: workspace.connection, scope: workspace.scope };
    const query: Atom.Atom<
      AsyncResult.AsyncResult<
        ReviewSnapshot,
        | Atom.Failure<ReturnType<typeof readChanges>>
        | Atom.Failure<ReturnType<typeof readBranchChanges>>
      >
    > =
      comparison.kind === 'worktree'
        ? Atom.readable(
            (get) =>
              AsyncResult.map(
                get(readChanges(input)),
                (answer): ReviewSnapshot => ({ kind: 'worktree', answer }),
              ),
            (refresh) => refresh(readChanges(input)),
          )
        : Atom.readable(
            (get) =>
              AsyncResult.map(
                get(
                  readBranchChanges({
                    ...input,
                    ...(comparison.base ? { base: comparison.base } : {}),
                  }),
                ),
                (answer): ReviewSnapshot => ({ kind: 'branch', answer }),
              ),
            (refresh) =>
              refresh(
                readBranchChanges({
                  ...input,
                  ...(comparison.base ? { base: comparison.base } : {}),
                }),
              ),
          );
    return query;
  },
);

export function useReviewSnapshot(
  workspace: ReviewWorkspace & Pick<Workspace, 'worktree'>,
  chosen: ReviewComparison,
) {
  const pullBase = usePullRequestBase(workspace);
  const comparison =
    chosen.kind === 'branch' && !chosen.base && pullBase
      ? { kind: 'branch' as const, base: pullBase }
      : chosen;
  const query = snapshots({
    workspace: { connection: workspace.connection, scope: workspace.scope },
    comparison,
  });
  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);
  const identity = JSON.stringify([workspace.scope, comparison]);
  const [kept, setKept] = useState<{
    identity: string;
    value: ReviewSnapshot;
  }>();
  const value = AsyncResult.value(result);
  if (
    Option.isSome(value) &&
    (kept?.identity !== identity || kept.value !== value.value)
  )
    setKept({ identity, value: value.value });
  return {
    result: retainedResult(
      result,
      kept?.identity === identity ? kept : undefined,
    ),
    refresh,
  };
}

export function useReviewMarks(
  workspace: Workspace,
  snapshot?: ReviewSnapshot,
) {
  const query = readReviewedFiles({
    connection: workspace.connection,
    scope: workspace.scope,
    range: snapshot ? reviewRange(snapshot) : WORKTREE_RANGE,
  });
  return { result: useAtomValue(query), refresh: useAtomRefresh(query) };
}

export function useFileReview(
  workspace: Workspace,
  comparison: ReviewComparison,
) {
  const snapshot = useReviewSnapshot(workspace, comparison);
  const marks = useReviewMarks(
    workspace,
    AsyncResult.isSuccess(snapshot.result) ? snapshot.result.value : undefined,
  );
  const results: readonly AsyncResult.AsyncResult<unknown, unknown>[] = [
    snapshot.result,
    marks.result,
  ];
  return {
    labels: fileReviewLabels(snapshot.result, marks.result),
    changes: snapshotChangeMarks(snapshot.result),
    unavailable: results.some(AsyncResult.isFailure),
    pending: results.some(
      (result) => AsyncResult.isInitial(result) || result.waiting,
    ),
    refresh: () => {
      snapshot.refresh();
      marks.refresh();
    },
  };
}

type ChunkDiffs = AsyncResult.AsyncResult<
  ReadonlyMap<string, DiffContent | undefined>,
  unknown
>;

const retryBranchDiffs = Atom.fnSync((query: Atom.Atom<unknown>, get) =>
  get.refresh(query),
);

export const changePageDiffs = Atom.family(
  ({
    workspace,
    comparison,
    keys,
  }: {
    workspace: ReviewWorkspace;
    comparison: ReviewComparison;
    keys: readonly string[];
  }) => {
    const source: {
      query: Atom.Atom<unknown> | undefined;
      window: ReturnType<typeof readChangeDiffWindow> | undefined;
    } = { query: undefined, window: undefined };
    return Atom.writable(
      (get): ChunkDiffs => {
        get.mount(retryBranchDiffs);
        source.query = undefined;
        source.window = undefined;
        const current = chunkDiffs(
          (query) => {
            source.query = query;
            return get(query);
          },
          (window) => {
            source.window = window;
            return get(source.window);
          },
          get(snapshots({ workspace, comparison })),
          workspace,
          keys,
        );
        return keepLoadedChunk(
          current,
          Option.getOrUndefined(get.self<ChunkDiffs>()),
        );
      },
      (ctx, _: void) => {
        if (source.window) ctx.set(source.window, undefined);
        else if (source.query) ctx.set(retryBranchDiffs, source.query);
        else ctx.refreshSelf();
      },
      (refresh) =>
        refresh(source.query ?? snapshots({ workspace, comparison })),
    );
  },
);

function chunkDiffs(
  get: <A>(query: Atom.Atom<A>) => A,
  getWindow: (
    window: ReturnType<typeof readChangeDiffWindow>,
  ) => Atom.Type<ReturnType<typeof readChangeDiffWindow>>,
  snapshot: AsyncResult.AsyncResult<ReviewSnapshot, unknown>,
  workspace: ReviewWorkspace,
  keys: readonly string[],
): ChunkDiffs {
  if (!AsyncResult.isSuccess(snapshot))
    return AsyncResult.map(snapshot, () => new Map());
  const entries = changeEntries(snapshot.value).filter((entry) =>
    keys.includes(entry.key),
  );
  const input = { connection: workspace.connection, scope: workspace.scope };
  if (snapshot.value.kind === 'branch') {
    const { mergeBaseOid, head } = snapshot.value.answer;
    const paths = entries.flatMap((entry) =>
      entry.read.kind === 'branch' ? [[...entry.read.paths]] : [],
    );
    if (!mergeBaseOid || paths.length === 0)
      return AsyncResult.success(new Map());
    return AsyncResult.map(
      get(
        readBranchDiffs({
          ...input,
          input: { baseOid: mergeBaseOid, headOid: head.oid, paths },
        }),
      ),
      (answer) =>
        new Map(
          answer.diffs.map((diff) => [diff.paths.join('\0'), diff.content]),
        ),
    );
  }
  const diffs = entries.flatMap((entry) =>
    entry.read.kind === 'diff' ? [{ entry, read: entry.read }] : [],
  );
  if (diffs.length === 0) return AsyncResult.success(new Map());
  const windowAtom = readChangeDiffWindow({
    ...input,
    statusToken: snapshot.value.answer.statusToken,
    read: snapshot.value.answer.read,
    expectedFiles: [
      ...new Map(
        diffs.map(({ entry, read }) => [
          entry.path,
          { path: entry.path, fingerprint: read.fingerprint },
        ]),
      ).values(),
    ],
    selections: diffs.map(({ read }) => read.selection),
  });
  const window = getWindow(windowAtom);
  return AsyncResult.map(
    window.result,
    (contents) =>
      new Map(
        diffs.map(({ entry, read }) => [
          entry.key,
          contents.get(selectionKey(read.selection)),
        ]),
      ),
  );
}
