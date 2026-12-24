import type { ReactNode } from 'react';
import { Keyboard } from 'react-native';
import { useAtom } from '@effect/atom-react';
import { quotedAnswer } from '@porcelain/client/comments/rules';
import {
  askedText,
  developerTurns,
  earlierConversations,
  type AgentMessage,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Spinner } from '../../../components/ui/spinner';
import { Message } from '../../../components/ui/message';
import type { KeyboardScroller } from '../../../components/ui/keyboard-reveal';
import { MessageComposer } from '../../../components/ui/message-composer';
import { RichText } from '../../../components/ui/rich-text';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';
import { useSaveComment } from '../../comments';
import { useAnswerActivity } from '../queries/walkthrough';
import { useAnswerRetry, useAsk } from '../commands/conversations';
import {
  useConversations,
  type ConversationOwner,
} from '../queries/conversations';
import { walkthroughAsking } from '../store';
import { useWritesBlocked } from '../../access';

type Props = { owner: ConversationOwner };

function LinkButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      label={label}
      variant="plain"
      size="sm"
      align="start"
      className="-ml-3.5 self-start"
      disabled={disabled}
      onPress={onPress}
    />
  );
}

function AddToReview({
  owner,
  stepTitle,
  from,
  text,
}: Props & { stepTitle: string; from: string; text: string }) {
  const save = useSaveComment(owner.workspace, {
    anchor: { kind: 'step', title: stepTitle },
    from,
  });
  const blocked = useWritesBlocked(owner.workspace.connection.environmentId);
  if (save.saved)
    return (
      <Text variant="caption" tone="muted" accessibilityRole="alert">
        Added to the review
      </Text>
    );
  return (
    <>
      <Button
        label="Add to review"
        variant="plain"
        size="sm"
        align="start"
        className="-ml-3.5 self-start"
        pending={save.pending}
        disabled={blocked}
        onPress={() => void save.save(text)}
      />
      {save.failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {save.failure}
        </Text>
      ) : null}
    </>
  );
}

function Answering({ owner, messageId }: Props & { messageId: string }) {
  const activity = useAnswerActivity(owner.workspace, messageId);
  return (
    <Box className="flex-row items-center py-4" gap={2}>
      <Spinner inline />
      {activity === undefined ? null : (
        <Text
          variant="secondary"
          tone="muted"
          numberOfLines={1}
          className="shrink"
        >
          {activity}
        </Text>
      )}
    </Box>
  );
}

function AgentReply({
  owner,
  message,
  question,
  stepTitle,
}: Props & {
  message: AgentMessage;
  question: string;
  stepTitle: string | undefined;
}) {
  const { failure, waiting, retry } = useAnswerRetry(owner);
  const blocked = useWritesBlocked(owner.workspace.connection.environmentId);
  const state = message.state;
  return (
    <Message author="Walkthrough agent">
      {state.status === 'answering' ? (
        <Answering owner={owner} messageId={message.replyTo} />
      ) : null}
      {state.status === 'answered' ? <RichText text={state.text} /> : null}
      {state.status === 'failed' ? (
        <Text accessibilityRole="alert">{state.failure.message}</Text>
      ) : null}
      {state.status === 'failed' ? (
        <LinkButton
          label="Try again"
          disabled={waiting || blocked}
          onPress={() => retry(message.replyTo)}
        />
      ) : null}
      {state.status === 'answered' && stepTitle !== undefined ? (
        <AddToReview
          owner={owner}
          stepTitle={stepTitle}
          from={message.id}
          text={quotedAnswer(question, state.text)}
        />
      ) : null}
      {failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {failure}
        </Text>
      ) : null}
    </Message>
  );
}

type Turn = ReturnType<typeof developerTurns>[number];

export function ConversationTurn({
  owner,
  turn: { message, reply },
  stepTitle,
}: Props & { turn: Turn; stepTitle: string | undefined }) {
  const question = askedText(message);
  return (
    <Box gap={3}>
      <Message align="end">
        <RichText text={question} />
      </Message>
      {reply ? (
        <AgentReply
          owner={owner}
          message={reply}
          question={question}
          stepTitle={stepTitle}
        />
      ) : null}
    </Box>
  );
}

function Composer({
  owner,
  title,
  scroller,
}: Props & { title: string; scroller: KeyboardScroller }) {
  const { text, failure, waiting, change, send } = useAsk(owner, title);
  const blocked = useWritesBlocked(owner.workspace.connection.environmentId);
  return (
    <MessageComposer
      value={text}
      placeholder="Ask about this step"
      sending={waiting}
      disabled={blocked}
      error={failure}
      onChangeText={change}
      scroller={scroller}
      onSend={() => {
        if (blocked) return;
        Keyboard.dismiss();
        send();
      }}
    />
  );
}

export function WalkthroughConversation({
  owner,
  title,
  stepTitle,
  turns,
  actions,
  scroller,
}: Props & {
  title: string;
  stepTitle: string;
  turns: readonly Turn[];
  actions: ReactNode;
  scroller: KeyboardScroller;
}) {
  const { failed, refresh } = useConversations(owner);
  const [asking, setAsking] = useAtom(
    walkthroughAsking(JSON.stringify([owner.workspace.key, title])),
  );
  return (
    <Box gap={3}>
      <Box className="-ml-3.5 flex-row flex-wrap items-center">
        {actions}
        <Button
          label="Ask"
          variant="plain"
          size="sm"
          accessibilityLabel="Ask about this step"
          onPress={() => setAsking(!asking)}
        />
      </Box>
      {failed ? (
        <Box className="flex-row flex-wrap items-center" gap={2}>
          <Text variant="caption" tone="muted" accessibilityRole="alert">
            Questions could not be read.
          </Text>
          <Button
            label="Try again"
            variant="plain"
            size="sm"
            onPress={refresh}
          />
        </Box>
      ) : null}
      {turns.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={stepTitle}
        />
      ))}
      {asking || turns.length > 0 ? (
        <Composer owner={owner} title={title} scroller={scroller} />
      ) : null}
    </Box>
  );
}

export function EarlierComments({
  owner,
  titles,
}: Props & { titles: readonly string[] }) {
  const { view } = useConversations(owner);
  const earlier = earlierConversations(view, titles).flatMap(developerTurns);
  if (!earlier.length) return null;
  return (
    <Box gap={3}>
      <Separator />
      <Text variant="secondary" weight="semibold" accessibilityRole="header">
        Earlier questions
      </Text>
      {earlier.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={undefined}
        />
      ))}
    </Box>
  );
}
