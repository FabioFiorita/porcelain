import { useAtomMount, useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { useLocation } from '@tanstack/react-router';
import { Option } from 'effect';
import { Atom, AsyncResult } from 'effect/reactivity';
import {
  answerActivity,
  readingOf,
  readWalkthrough,
  readWalkthroughAsset,
  viewWalkthrough,
  walkthroughActivity,
} from '@porcelain/client/walkthroughs';
import {
  walkthroughPhase,
  walkthroughTabTitle,
  worktreeOpening,
  type WorktreeOpening,
} from '@porcelain/client/walkthroughs/rules';
import { pageActivity } from '@/features/workspace/index';
import { useSettledRead } from '@/shared/query/confirmed-read';
import type { ReviewScope } from '@porcelain/client/changes/rules';
import type { ConnectionContext } from '@/shared/workspace/connection';

function worktreeSelection(scope: ReviewScope, context: ConnectionContext) {
  return {
    connection: context.connection,
    scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
  };
}

const focusedWalkthrough = Atom.family(
  (selection: Parameters<typeof readWalkthrough>[0]) =>
    readWalkthrough(selection).pipe(
      Atom.refreshOnWindowFocus,
      Atom.setIdleTTL(0),
    ),
);

export function useWalkthrough(scope: ReviewScope, context: ConnectionContext) {
  const atom = focusedWalkthrough(worktreeSelection(scope, context));
  const result = useAtomValue(atom);
  const read = Option.getOrUndefined(AsyncResult.value(result));
  return {
    result,
    read,
    phase: read ? walkthroughPhase(read) : undefined,
    refresh: useAtomRefresh(atom),
  };
}

export function useSettledWalkthrough(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  return useSettledRead(focusedWalkthrough(worktreeSelection(scope, context)));
}

const notInView = Atom.make(undefined);

export function useWalkthroughInView(
  scope: ReviewScope,
  context: ConnectionContext,
  hidden: boolean,
) {
  const covered = useLocation({
    select: ({ pathname }) => pathname.startsWith('/settings'),
  });
  useAtomMount(
    hidden || covered
      ? notInView
      : viewWalkthrough({
          ...worktreeSelection(scope, context),
          activity: pageActivity,
        }),
  );
}

export function useWalkthroughActivity(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  return useAtomValue(
    walkthroughActivity({
      environmentId: context.connection.environmentId,
      worktreeId: scope.worktreeId,
      change: 'run',
    }),
  );
}

export function useAnswerActivity(
  scope: ReviewScope,
  context: ConnectionContext,
  messageId: string,
) {
  return useAtomValue(
    answerActivity({
      environmentId: context.connection.environmentId,
      worktreeId: scope.worktreeId,
      messageId,
    }),
  );
}

export function useWalkthroughContent(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  const { phase } = useWalkthrough(scope, context);
  return phase?.kind === 'ready' ? phase : undefined;
}

export function useWalkthroughTabTitle(
  scope: ReviewScope,
  context: ConnectionContext,
) {
  const { read } = useWalkthrough(scope, context);
  return read ? walkthroughTabTitle(read) : 'Walkthrough';
}

export function useWorktreeFirstDocument(
  scope: ReviewScope,
  context: ConnectionContext,
): WorktreeOpening {
  const { result } = useWalkthrough(scope, context);
  return worktreeOpening({
    walkthrough: readingOf(result, (read) => read),
  });
}

const assetUrl = Atom.family(
  (input: Parameters<typeof readWalkthroughAsset>[0]) =>
    Atom.make((get) => {
      const result = get(readWalkthroughAsset(input));
      return AsyncResult.map(result, (bytes) => {
        const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)]));
        get.addFinalizer(() => URL.revokeObjectURL(url));
        return url;
      });
    }),
);

export function useWalkthroughAssetUrl(input: {
  scope: ReviewScope;
  context: ConnectionContext;
  runId: string;
  assetId: string;
}) {
  const read = {
    ...worktreeSelection(input.scope, input.context),
    runId: input.runId,
    assetId: input.assetId,
  };
  return {
    url: useAtomValue(assetUrl(read)),
    retry: useAtomRefresh(readWalkthroughAsset(read)),
  };
}
