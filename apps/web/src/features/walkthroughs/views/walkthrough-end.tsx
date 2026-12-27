import {
  plainText,
  reviewCodeCount,
  walkthroughCalls,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { CommentsSummary } from '@/features/comments/index';
import type { ComparedBranch, DocumentProps } from '@/features/workspace/index';
import { Button } from '@/components/ui/button';
import { useConversations } from '../queries/conversations';
import { EarlierComments } from './walkthrough-conversation';
import { ReviewCode } from './walkthrough-code';
import { WalkthroughMerge } from './walkthrough-merge';

function OpenCalls({
  document,
  run,
  content,
  onOpen,
}: {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
  onOpen: (step: number) => void;
}) {
  const { view } = useConversations({ ...document, run });
  const open = walkthroughCalls(content, view?.decisions).filter(
    ({ state }) => state !== 'decided',
  );
  if (!view || open.length === 0) return null;
  return (
    <ul aria-label="Your calls" className="flex flex-col gap-1">
      {open.map(({ step, decision, state }) => (
        <li
          key={step}
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui"
        >
          <span className="font-medium text-warn">
            {state === 'open' ? 'Your call' : 'Needs a commit'}
          </span>
          <span className="min-w-0 text-pretty">
            {plainText(decision.question)}
          </span>
          <Button variant="link" size="flush" onClick={() => onOpen(step)}>
            Open step {step}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function WalkthroughEnd({
  document,
  run,
  content,
  outside,
  branch,
  onOpen,
}: {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
  outside: ReviewCodeFiles;
  branch: ComparedBranch | undefined;
  onOpen: (step: number) => void;
}) {
  const count = reviewCodeCount(branch ? outside : { ...outside, branch: [] });
  return (
    <section
      aria-labelledby="walkthrough-end"
      className="flex min-w-0 flex-col gap-5 border-t pt-6"
    >
      <h2 id="walkthrough-end" className="text-section font-semibold">
        Before you merge
      </h2>
      <OpenCalls
        document={document}
        run={run}
        content={content}
        onOpen={onOpen}
      />
      {count > 0 && (
        <details className="flex min-w-0 flex-col">
          <summary className="cursor-pointer text-ui font-medium">
            {count === 1 ? '1 changed file' : `${count} changed files`} outside
            these steps
          </summary>
          <div className="pt-3">
            <ReviewCode
              document={document}
              entry="review:not-covered"
              code={outside}
              branch={branch}
              eager
              label="Outside these steps"
            />
          </div>
        </details>
      )}
      <CommentsSummary owner={document} />
      <EarlierComments
        owner={{ ...document, run }}
        titles={content.stops.map((stop) => stop.title)}
      />
      <WalkthroughMerge document={document} run={run} content={content} />
    </section>
  );
}
