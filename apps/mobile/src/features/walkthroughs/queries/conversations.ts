import { useAtomRefresh, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  readWalkthroughConversations,
  walkthroughActivity,
} from '@porcelain/client/walkthroughs';
import type { WalkthroughRun } from '@porcelain/client/walkthroughs/rules';
import type { Workspace } from '../../projects/index';
import { walkthroughSelection } from './walkthrough';

export type ConversationOwner = {
  workspace: Workspace;
  run: Pick<WalkthroughRun, 'id' | 'branch'>;
};

export function conversationSelection({ workspace, run }: ConversationOwner) {
  return { ...walkthroughSelection(workspace), runId: run.id };
}

export function useConversations(owner: ConversationOwner) {
  const atom = readWalkthroughConversations(conversationSelection(owner));
  const result = useAtomValue(atom);
  return {
    view: Option.getOrUndefined(AsyncResult.value(result)),
    failed: AsyncResult.isFailure(result),
    refresh: useAtomRefresh(atom),
  };
}

export function useAnswerActivity(
  { workspace }: ConversationOwner,
  messageId: string,
) {
  const activity = useAtomValue(
    walkthroughActivity({
      environmentId: workspace.connection.environmentId,
      worktreeId: workspace.scope.worktreeId,
      change: 'conversations',
    }),
  );
  return activity?.messageId === messageId ? activity.message : undefined;
}
