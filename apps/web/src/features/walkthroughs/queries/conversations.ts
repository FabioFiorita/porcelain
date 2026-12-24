import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  readWalkthroughConversations,
  walkthroughActivity,
} from '@porcelain/client/walkthroughs';
import type { WalkthroughRun } from '@porcelain/client/walkthroughs/rules';
import type { DocumentProps } from '@/features/workspace/index';

export type ConversationScope = Pick<DocumentProps, 'scope' | 'context'> & {
  run: Pick<WalkthroughRun, 'id' | 'branch'>;
};

export function conversationSelection({
  scope,
  context,
  run,
}: ConversationScope) {
  return {
    connection: context.connection,
    runId: run.id,
    scope: { projectId: scope.projectId, worktreeId: scope.worktreeId },
  };
}

export function useConversations(props: ConversationScope) {
  const atom = readWalkthroughConversations(conversationSelection(props));
  const result = useAtomValue(atom);
  return {
    view: Option.getOrUndefined(AsyncResult.value(result)),
    failed: AsyncResult.isFailure(result),
    refresh: useAtomRefresh(atom),
  };
}

export function useAnswerActivity(
  { scope, context }: ConversationScope,
  messageId: string,
) {
  const activity = useAtomValue(
    walkthroughActivity({
      environmentId: context.connection.environmentId,
      worktreeId: scope.worktreeId,
      change: 'conversations',
    }),
  );
  return activity?.messageId === messageId ? activity.message : undefined;
}
