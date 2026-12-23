import { CopyIcon } from 'lucide-react';
import {
  plainText,
  stepMarkdown,
  stepTurns,
  stopConversations,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import type { ComparedBranch, DocumentProps } from '@/features/workspace/index';
import { copyText } from '@/shared/workspace/copy';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import type { FileReview } from '../queries/review';
import { RichText } from './rich-text';
import { StepButton } from './step-button';
import { StepCall } from './walkthrough-decision';
import { WalkthroughPictures } from './walkthrough-evidence';
import { WalkthroughExcerpt } from './walkthrough-excerpt';
import { StepFiles } from './walkthrough-files';
import { WalkthroughConversation } from './walkthrough-conversation';

type StepProps = {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
  step: number;
};

export function CopyStep({ document, run, content, step }: StepProps) {
  const { view } = useConversations({ ...document, run });
  return (
    <StepButton
      label="Copy this step for an agent"
      icon={<CopyIcon />}
      disabled={false}
      onClick={() =>
        copyText(
          stepMarkdown({
            run,
            stop: content.stops[step - 1]!,
            step,
            total: content.stops.length,
            decisions: view?.decisions,
          }),
          'step',
        )
      }
    />
  );
}

export function WalkthroughStep({
  document,
  run,
  content,
  step,
  branch,
  review,
}: StepProps & {
  branch: ComparedBranch | undefined;
  review: FileReview;
}) {
  const stop = content.stops[step - 1]!;
  const owner: ConversationScope = { ...document, run };
  const { view } = useConversations(owner);
  const { onLines, below } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const title = plainText(stop.title);
  return (
    <article
      aria-labelledby="walkthrough-step"
      className="flex min-w-0 flex-col gap-6"
    >
      <header className="flex flex-col gap-2">
        <h2
          id="walkthrough-step"
          tabIndex={-1}
          className="max-w-reading text-subpage-title font-semibold text-balance outline-none"
        >
          <RichText text={stop.title} />
        </h2>
        <p className="max-w-reading text-prose text-pretty text-foreground-2">
          <RichText text={stop.summary} />
        </p>
      </header>
      {stop.attention && (
        <StepCall owner={owner} step={step} attention={stop.attention} />
      )}
      <WalkthroughPictures
        scope={document.scope}
        context={document.context}
        run={run}
        pictures={stop.pictures}
      />
      {stop.excerpts.map((excerpt, index) => (
        <WalkthroughExcerpt
          key={index}
          document={document}
          owner={owner}
          title={stop.title}
          excerpt={excerpt}
          turns={onLines[index]!}
          review={review}
        />
      ))}
      <StepFiles
        document={document}
        step={step}
        groups={stop.files}
        branch={branch}
        review={review}
      />
      <WalkthroughConversation
        owner={owner}
        title={stop.title}
        stepTitle={title}
        turns={below}
      />
    </article>
  );
}
