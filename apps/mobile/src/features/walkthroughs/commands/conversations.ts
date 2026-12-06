import { useState } from 'react';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import type { Atom } from 'effect/reactivity';
import {
  decideWalkthroughCall,
  walkthroughCallDecision,
  walkthroughCommandBinding,
  walkthroughConversationCommands,
  walkthroughDraft,
  walkthroughDraftBinding,
} from '@porcelain/client/walkthroughs';
import { conversationFailure } from '@porcelain/client/walkthroughs/rules';
import {
  conversationSelection,
  type ConversationOwner,
} from '../queries/conversations';
import { useWriteAllowed } from '../../access';

function useBound<I, A, E>(command: Atom.AtomResultFn<I, A, E>) {
  return walkthroughCommandBinding(useAtom(command, { mode: 'promiseExit' }));
}

function commandsOf(owner: ConversationOwner) {
  return walkthroughConversationCommands(conversationSelection(owner));
}

export function useAnswerRetry(owner: ConversationOwner) {
  const retry = useBound(commandsOf(owner).retryAnswer);
  const [failure, setFailure] = useState<string>();
  const allowed = useWriteAllowed(owner.workspace.connection.environmentId);
  return {
    failure,
    waiting: retry.waiting,
    retry: (messageId: string) => {
      if (!allowed()) return;
      setFailure(undefined);
      retry
        .run(messageId)
        .catch((error: unknown) => setFailure(conversationFailure(error)));
    },
  };
}

export function useDecideCall(
  owner: ConversationOwner,
  step: number,
  call: number,
) {
  const target = { ...conversationSelection(owner), step, call };
  const decide = useAtomSet(decideWalkthroughCall(target));
  const allowed = useWriteAllowed(owner.workspace.connection.environmentId);
  return {
    ...useAtomValue(walkthroughCallDecision(target)),
    decide: (decided: boolean, option?: string) => {
      if (allowed()) decide({ decided, option });
    },
  };
}

export function useAsk(owner: ConversationOwner, title: string) {
  const selection = conversationSelection(owner);
  const allowed = useWriteAllowed(owner.workspace.connection.environmentId);
  const binding = walkthroughDraftBinding(
    useAtom(walkthroughDraft(selection, owner.run, title)),
    useBound(walkthroughConversationCommands(selection).addMessage),
    { runId: selection.runId, title },
  );
  return {
    ...binding,
    send: () => {
      if (allowed()) binding.send();
    },
  };
}
