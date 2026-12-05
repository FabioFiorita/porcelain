import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { Base64 } from 'effect/encoding';
import { Atom, AsyncResult } from 'effect/reactivity';
import { readBranchChanges, readChanges } from '@porcelain/client/changes';
import {
  readWalkthrough,
  readWalkthroughAsset,
  walkthroughActivity,
} from '@porcelain/client/walkthroughs';
import {
  reviewCodeSections,
  uncoveredPaths,
  walkthroughPhase,
  type WalkthroughContent,
} from '@porcelain/client/walkthroughs/rules';
import type { Workspace } from '../../projects/index';
import { usePullRequestBase } from '../../workspace/index';

type Selection = Pick<Workspace, 'connection' | 'scope'>;
type BranchSelection = Pick<Workspace, 'connection' | 'scope' | 'worktree'>;

function useBranchSelection(workspace: BranchSelection) {
  const base = usePullRequestBase(workspace);
  return {
    ...walkthroughSelection(workspace),
    ...(base ? { base } : {}),
  };
}

export function walkthroughSelection(workspace: Selection) {
  return { connection: workspace.connection, scope: workspace.scope };
}

export function useWalkthrough(workspace: Selection) {
  const atom = readWalkthrough(walkthroughSelection(workspace));
  const result = useAtomValue(atom);
  const read = Option.getOrUndefined(AsyncResult.value(result));
  return {
    result,
    phase: read ? walkthroughPhase(read) : undefined,
    refresh: useAtomRefresh(atom),
  };
}

export function useWalkthroughActivity(workspace: Selection) {
  return useAtomValue(
    walkthroughActivity({
      environmentId: workspace.connection.environmentId,
      worktreeId: workspace.scope.worktreeId,
    }),
  );
}

export function useReadyWalkthrough(workspace: Selection) {
  const { phase } = useWalkthrough(workspace);
  return phase?.kind === 'ready' ? phase : undefined;
}

function useBranchFiles(workspace: BranchSelection) {
  const result = useAtomValue(readBranchChanges(useBranchSelection(workspace)));
  return Option.getOrUndefined(AsyncResult.value(result))?.files ?? [];
}

export function useWalkthroughFiles(workspace: BranchSelection) {
  const branch = useBranchFiles(workspace);
  const result = useAtomValue(readChanges(walkthroughSelection(workspace)));
  const worktree =
    Option.getOrUndefined(AsyncResult.value(result))?.changes ?? [];
  return { branch, worktree };
}

const assetData = Atom.family(
  (input: Parameters<typeof readWalkthroughAsset>[0]) =>
    Atom.make((get) =>
      AsyncResult.map(get(readWalkthroughAsset(input)), (bytes) =>
        Base64.encode(Uint8Array.from(bytes)),
      ),
    ),
);

export function useWalkthroughAsset(input: {
  workspace: Selection;
  runId: string;
  assetId: string;
}) {
  const asset = {
    ...walkthroughSelection(input.workspace),
    runId: input.runId,
    assetId: input.assetId,
  };
  return {
    result: useAtomValue(assetData(asset)),
    refresh: useAtomRefresh(readWalkthroughAsset(asset)),
  };
}

export function useBranchFileList(workspace: BranchSelection) {
  const atom = readBranchChanges(useBranchSelection(workspace));
  const result = useAtomValue(atom);
  return {
    files: Option.getOrUndefined(AsyncResult.value(result))?.files,
    failed: AsyncResult.isFailure(result),
    waiting: result.waiting,
    retry: useAtomRefresh(atom),
  };
}

export function useCapturedExcerpt(input: {
  workspace: Selection;
  runId: string;
  step: number;
  block: number;
  node: string | undefined;
}) {
  const atom = readWalkthrough({
    ...walkthroughSelection(input.workspace),
    excerpt: {
      runId: input.runId,
      step: input.step,
      block: input.block,
      ...(input.node === undefined ? {} : { node: input.node }),
    },
  });
  return { result: useAtomValue(atom), retry: useAtomRefresh(atom) };
}

export function useWalkthroughScope(
  workspace: BranchSelection,
  content: WalkthroughContent,
) {
  const branch = Option.getOrUndefined(
    AsyncResult.value(
      useAtomValue(readBranchChanges(useBranchSelection(workspace))),
    ),
  )?.files;
  const worktree =
    Option.getOrUndefined(
      AsyncResult.value(
        useAtomValue(readChanges(walkthroughSelection(workspace))),
      ),
    )?.changes ?? [];
  const sections = reviewCodeSections({
    content,
    branch: branch ?? [],
    worktree,
  });
  const uncommitted = worktree.map((change) => change.path);
  return {
    uncommitted,
    uncovered: uncoveredPaths(sections.outside, branch !== undefined),
    files: branch
      ? { committed: branch.map((file) => file.path), uncommitted }
      : null,
  };
}
