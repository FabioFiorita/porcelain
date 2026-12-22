import { useState, type ReactNode } from 'react';
import { CopyIcon } from 'lucide-react';
import {
  attentionLabel,
  choiceLabel,
  plainText,
  reviewCodeCount,
  stepMarkdown,
  stepViews,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Fold, Folds } from '@/components/ui/folds';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ComparedBranch, DocumentProps } from '@/features/workspace/index';
import { copyText } from '@/shared/workspace/copy';
import { RichText } from './rich-text';
import { ComparisonTable, StepBlock } from './walkthrough-blocks';
import { ReviewCode } from './walkthrough-code-document';
import { StepButton } from './step-button';
import { useConversations } from '../queries/conversations';
import type { WalkthroughPull } from '../queries/pull';

export type Conversation = (target: { step: number }) => ReactNode;

export type Decision = (target: {
  step: number;
  index: number;
  comparison: WalkthroughStop['callouts'][number]['comparison'];
}) => ReactNode;

const FULL_DIFF = 'full-diff';

function CopyStep({
  stop,
  step,
  total,
  run,
  props,
}: {
  stop: WalkthroughStop;
  step: number;
  total: number;
  run: WalkthroughRun;
  props: DocumentProps;
}) {
  const { view } = useConversations({ ...props, run });
  return (
    <StepButton
      label={`Copy step ${step} for an agent`}
      icon={<CopyIcon />}
      disabled={false}
      onClick={() =>
        copyText(
          stepMarkdown({
            run,
            stop,
            step,
            total,
            decisions: view?.decisions,
          }),
          'step',
        )
      }
    />
  );
}

function StepNotes({ stop }: { stop: WalkthroughStop }) {
  const { detail, choice, watch, untested } = stop;
  if (!detail && !choice && !watch && !untested) return null;
  return (
    <Folds aria-label="More about this step">
      {detail && (
        <Fold value="detail" label="How it works">
          <RichText text={detail} />
        </Fold>
      )}
      {choice && (
        <Fold
          value="choice"
          label={choiceLabel(choice)}
          warns={choice.by === 'unconfirmed'}
        >
          <RichText text={choice.text} />
          {choice.quote && (
            <q className="mt-1 block text-foreground italic">{choice.quote}</q>
          )}
        </Fold>
      )}
      {watch && (
        <Fold value="watch" label="Watch for">
          <RichText text={watch} />
        </Fold>
      )}
      {untested && (
        <Fold value="untested" label="Not tested" warns>
          <RichText text={untested} />
        </Fold>
      )}
    </Folds>
  );
}

function CallPanel({
  stop,
  step,
  decision,
}: {
  stop: WalkthroughStop;
  step: number;
  decision: Decision | undefined;
}) {
  return stop.callouts.map(({ attention, comparison }, index) => (
    <section
      key={index}
      aria-label={`Your call: ${attentionLabel(attention)}`}
      className="flex flex-col gap-2 border-l-2 border-warn pl-4"
    >
      <p className="text-caption font-medium text-warn">
        Your call · {attentionLabel(attention)}
      </p>
      <h3 className="max-w-reading text-section font-semibold text-pretty">
        <RichText text={attention.question} />
      </h3>
      <p className="max-w-reading text-ui text-foreground-2">
        <RichText text={attention.note} />
      </p>
      {decision
        ? decision({ step, index, comparison })
        : comparison && <ComparisonTable comparison={comparison} />}
    </section>
  ));
}

function StepViews({
  stop,
  step,
  run,
  props,
  code,
  branch,
  eager,
  pull,
}: StepScreenProps) {
  const views = stepViews(stop.blocks);
  const files =
    code === undefined
      ? 0
      : reviewCodeCount(branch ? code : { ...code, branch: [] });
  const first = views.length > 0 ? '0' : FULL_DIFF;
  const [visited, setVisited] = useState<readonly unknown[]>([first]);
  if (views.length === 0 && files === 0) return null;
  return (
    <Tabs
      defaultValue={first}
      onValueChange={(view) => setVisited([...visited, view])}
    >
      <div className="min-w-0 overflow-x-auto overflow-y-hidden pb-px">
        <TabsList variant="line" aria-label="What this step shows">
          {views.map(({ label }, index) => (
            <TabsTrigger key={index} value={String(index)}>
              {label}
            </TabsTrigger>
          ))}
          {files > 0 && (
            <TabsTrigger value={FULL_DIFF}>
              Full diff · {files === 1 ? '1 file' : `${files} files`}
            </TabsTrigger>
          )}
        </TabsList>
      </div>
      {views.map(({ block }, index) => (
        <TabsContent
          key={index}
          value={String(index)}
          keepMounted={visited.includes(String(index))}
        >
          <StepBlock
            block={block}
            step={step}
            title={plainText(stop.title)}
            run={run}
            document={props}
            pull={pull}
          />
        </TabsContent>
      ))}
      {code && files > 0 && (
        <TabsContent
          value={FULL_DIFF}
          keepMounted={visited.includes(FULL_DIFF)}
        >
          <ReviewCode
            document={props}
            entry={`review:step-${step}`}
            code={code}
            branch={branch}
            eager={eager}
            label={`Step ${step}`}
          />
        </TabsContent>
      )}
    </Tabs>
  );
}

type StepScreenProps = {
  pull: WalkthroughPull;
  stop: WalkthroughStop;
  step: number;
  total: number;
  run: WalkthroughRun;
  props: DocumentProps;
  code: ReviewCodeFiles | undefined;
  branch: ComparedBranch | undefined;
  eager: boolean;
  conversation: Conversation;
  decision: Decision;
};

export function StepScreen(screen: StepScreenProps) {
  const { stop, step, total, run, props, conversation, decision } = screen;
  return (
    <article
      aria-labelledby={`walkthrough-step-${step}`}
      className="flex min-w-0 flex-col gap-5"
    >
      <header className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <h2
            id={`walkthrough-step-${step}`}
            tabIndex={-1}
            data-screen-title=""
            className="max-w-reading min-w-0 flex-1 text-subpage-title font-semibold text-balance outline-none"
          >
            <span className="sr-only">Step {step}: </span>
            <RichText text={stop.title} />
          </h2>
          <span className="shrink-0">
            <CopyStep
              stop={stop}
              step={step}
              total={total}
              run={run}
              props={props}
            />
          </span>
        </div>
        <p className="max-w-reading text-lead text-pretty text-foreground-2">
          <RichText text={stop.explanation} />
        </p>
      </header>
      <CallPanel stop={stop} step={step} decision={decision} />
      <StepNotes stop={stop} />
      <StepViews {...screen} />
      {conversation({ step })}
    </article>
  );
}
