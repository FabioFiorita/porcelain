import { useState } from 'react';
import { conversationFailure } from '@porcelain/client/walkthroughs/rules';
import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { type Atom } from 'effect/reactivity';
import {
  decideWalkthroughCall,
  walkthroughCallDecision,
  walkthroughCommandBinding,
  walkthroughConversationCommands,
  walkthroughDraft,
  walkthroughDraftBinding,
} from '@porcelain/client/walkthroughs';
import {
  conversationSelection,
  type ConversationScope,
} from '../queries/conversations';

function useCommand<I, A, E>(atom: Atom.AtomResultFn<I, A, E>) {
  return walkthroughCommandBinding(useAtom(atom, { mode: 'promiseExit' }));
}

function useConversationCommands(props: ConversationScope) {
  const commands = walkthroughConversationCommands(
    conversationSelection(props),
  );
  return {
    retry: useCommand(commands.retryAnswer),
  };
}

export function useRetryAnswer(owner: ConversationScope, messageId: string) {
  const [failure, setFailure] = useState<string>();
  const commands = useConversationCommands(owner);
  const retry = () => {
    setFailure(undefined);
    void commands.retry
      .run(messageId)
      .catch((error: unknown) => setFailure(conversationFailure(error)));
  };
  return {
    failure,
    waiting: commands.retry.waiting,
    retry,
  };
}

export function useSendMessage(owner: ConversationScope, title: string) {
  const selection = conversationSelection(owner);
  return walkthroughDraftBinding(
    useAtom(walkthroughDraft(selection, owner.run, title)),
    useCommand(walkthroughConversationCommands(selection).addMessage),
    { runId: selection.runId, title },
  );
}

export function useAsk(owner: ConversationScope, title: string) {
  const [failure, setFailure] = useState<string>();
  const { run, waiting } = useCommand(
    walkthroughConversationCommands(conversationSelection(owner)).addMessage,
  );
  return {
    failure,
    waiting,
    ask: (question: string, onAsked?: () => void) => {
      setFailure(undefined);
      void run({ anchor: { kind: 'stop', title }, text: question.trim() }).then(
        onAsked,
        (error: unknown) => setFailure(conversationFailure(error)),
      );
    },
  };
}

export function useDecideCall(owner: ConversationScope, step: number) {
  const target = { ...conversationSelection(owner), step };
  const decide = useAtomSet(decideWalkthroughCall(target));
  return {
    ...useAtomValue(walkthroughCallDecision(target)),
    decide: (decided: boolean, option?: string) => decide({ decided, option }),
  };
}
