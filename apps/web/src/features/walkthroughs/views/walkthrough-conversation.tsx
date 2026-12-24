import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import {
  askedText,
  developerTurns,
  earlierConversations,
  type AgentMessage,
} from '@porcelain/client/walkthroughs/rules';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { Message, MessageContent } from '@/components/ui/message';
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';
import { useAnswerActivity } from '../queries/walkthrough';
import { useRetryAnswer, useSendMessage } from '../commands/conversations';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { TruncatedText } from '@/shared/views/truncated-text';
import { RichText } from './rich-text';
import { commentsAt, quotedAnswer } from '@porcelain/client/comments/rules';
import {
  DraftCard,
  useComments,
  useSaveComment,
} from '@/features/comments/index';

type Props = { owner: ConversationScope };
type Turn = ReturnType<typeof developerTurns>[number];

function Answering({ owner, messageId }: Props & { messageId: string }) {
  const activity = useAnswerActivity(owner.scope, owner.context, messageId);
  return (
    <>
      <p
        role="status"
        className={activity === undefined ? 'text-muted-foreground' : 'sr-only'}
      >
        Working…
      </p>
      {activity !== undefined && (
        <TruncatedText
          text={activity}
          className="text-muted-foreground"
          render={<p />}
        />
      )}
    </>
  );
}

function AgentReply({
  message,
  question,
  stepTitle,
  owner,
}: Props & {
  message: AgentMessage;
  question: string;
  stepTitle: string | undefined;
}) {
  const { failure, waiting, retry } = useRetryAnswer(owner, message.replyTo);
  const state = message.state;
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  return (
    <Message>
      <MessageContent className="max-w-reading">
        <Bubble variant="ghost" className="max-w-full">
          <BubbleContent className="whitespace-pre-wrap">
            {state.status === 'answered' && <RichText text={state.text} />}
            {state.status === 'answering' && (
              <Answering owner={owner} messageId={message.replyTo} />
            )}
            {state.status === 'failed' && <span>{state.failure.message}</span>}
          </BubbleContent>
        </Bubble>
        {state.status === 'failed' && (
          <Button
            variant="link"
            size="flush"
            className="self-start"
            disabled={waiting || Boolean(writeBlock)}
            aria-description={writeBlock}
            onClick={() => retry()}
          >
            Try again
          </Button>
        )}
        {state.status === 'answered' && stepTitle !== undefined && (
          <AddToReview
            owner={owner}
            stepTitle={stepTitle}
            from={message.id}
            text={quotedAnswer(question, state.text)}
          />
        )}
        {failure && (
          <p role="alert" className="text-caption text-destructive">
            {failure}
          </p>
        )}
      </MessageContent>
    </Message>
  );
}

function AddToReview({
  owner,
  stepTitle,
  from,
  text,
}: Props & { stepTitle: string; from: string; text: string }) {
  const review = useSaveComment(
    { scope: owner.scope, context: owner.context },
    { anchor: { kind: 'step', title: stepTitle }, from },
    () => undefined,
  );
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  if (review.saved)
    return (
      <span role="status" className="text-caption text-muted-foreground">
        Added to the review
      </span>
    );
  return (
    <>
      <Button
        variant="link"
        size="flush"
        className="self-start"
        disabled={review.waiting || Boolean(writeBlock)}
        aria-description={writeBlock}
        onClick={() => void review.submit(text)}
      >
        Add to review
      </Button>
      {review.failure && (
        <span role="alert" className="text-caption text-destructive">
          {review.failure}
        </span>
      )}
    </>
  );
}

export function ConversationTurn({
  turn: { message, reply },
  owner,
  stepTitle,
}: Props & { turn: Turn; stepTitle: string | undefined }) {
  const question = askedText(message);
  return (
    <div className="flex flex-col gap-2">
      <Message>
        <MessageContent className="max-w-reading">
          <Bubble variant="secondary">
            <BubbleContent className="whitespace-pre-wrap">
              <RichText text={question} />
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
      {reply && (
        <AgentReply
          owner={owner}
          message={reply}
          question={question}
          stepTitle={stepTitle}
        />
      )}
    </div>
  );
}

function Composer({
  owner,
  title,
  stepTitle,
  placeholder,
}: Props & {
  title: string;
  stepTitle: string;
  placeholder: string;
}) {
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const {
    text,
    failure,
    waiting,
    change,
    send: submit,
  } = useSendMessage(owner, title);
  const send = () => {
    if (!writeBlock) submit();
  };
  const {
    waiting: commenting,
    failure: commentFailure,
    submit: saveComment,
  } = useSaveComment(
    { scope: owner.scope, context: owner.context },
    { anchor: { kind: 'step', title: stepTitle } },
    () => change(''),
  );
  const comment = () => {
    const trimmed = text.trim();
    if (trimmed && !writeBlock) void saveComment(trimmed);
  };
  return (
    <>
      <InputGroup data-comment-composer="">
        <InputGroupTextarea
          value={text}
          rows={1}
          maxLength={8000}
          aria-label={placeholder}
          placeholder={placeholder}
          className="min-h-9"
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              (event.metaKey || event.ctrlKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!commenting) comment();
            }
          }}
        />
        <InputGroupAddon align="inline-end">
          <Tooltip>
            <TooltipTrigger
              render={
                <InputGroupButton
                  size="xs"
                  variant="outline"
                  aria-label="Ask"
                  focusableWhenDisabled
                  disabled={!text.trim() || waiting || Boolean(writeBlock)}
                  aria-description={writeBlock}
                  onClick={send}
                >
                  Ask
                </InputGroupButton>
              }
            />
            <TooltipContent>Ask the agent that wrote this</TooltipContent>
          </Tooltip>
          <InputGroupButton
            size="xs"
            variant="default"
            focusableWhenDisabled
            disabled={!text.trim() || commenting || Boolean(writeBlock)}
            aria-description={writeBlock}
            onClick={comment}
          >
            Comment
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {(failure ?? commentFailure) && (
        <p role="alert" className="text-caption text-destructive">
          {failure ?? commentFailure}
        </p>
      )}
    </>
  );
}

function StepDrafts({ owner, title }: Props & { title: string }) {
  const commentOwner = { scope: owner.scope, context: owner.context };
  const { view } = useComments(commentOwner);
  const drafts = commentsAt(
    view,
    (anchor) => anchor.kind === 'step' && anchor.title === title,
  );
  if (drafts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {drafts.map((comment) => (
        <DraftCard key={comment.id} owner={commentOwner} comment={comment} />
      ))}
    </div>
  );
}

export function WalkthroughConversation({
  owner,
  title,
  stepTitle,
  turns,
  placeholder = 'Comment on this step, or ask the agent',
}: Props & {
  title: string;
  stepTitle: string;
  turns: readonly Turn[];
  placeholder?: string;
}) {
  const { failed, refresh } = useConversations(owner);
  return (
    <section
      aria-label="Questions and comments"
      className="flex max-w-reading flex-col gap-3 not-in-[footer]:border-t not-in-[footer]:pt-5"
    >
      {failed && (
        <p role="alert" className="text-caption">
          Questions could not be read.{' '}
          <Button variant="link" size="flush" onClick={refresh}>
            Try again
          </Button>
        </p>
      )}
      {turns.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={stepTitle}
        />
      ))}
      <StepDrafts owner={owner} title={stepTitle} />
      <Composer
        owner={owner}
        title={title}
        stepTitle={stepTitle}
        placeholder={placeholder}
      />
    </section>
  );
}

export function EarlierComments({
  owner,
  titles,
}: Props & { titles: readonly string[] }) {
  const { view } = useConversations(owner);
  const turns = earlierConversations(view, titles).flatMap(developerTurns);
  if (turns.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-card-title font-semibold">Earlier questions</h3>
      {turns.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={undefined}
        />
      ))}
    </section>
  );
}
