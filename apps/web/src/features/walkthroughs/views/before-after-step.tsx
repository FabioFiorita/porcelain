import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  attentionLabel,
  plainText,
  reviewCodeCount,
  stepTurns,
  stopConversations,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughContent,
  type WalkthroughMedia,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import {
  type ComparedBranch,
  type DocumentProps,
} from '@/features/workspace/index';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { StepNumber } from './before-after-steps';
import { RichText } from './rich-text';
import { ReviewCode } from './walkthrough-code';
import { ConversationTurn } from './walkthrough-conversation';
import { StepCall, StepWarning } from './walkthrough-decision';
import { ComparedPicture } from './walkthrough-evidence';
import { ExcerptCode } from './walkthrough-excerpt';

type Source = {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
};

export function Side({
  name,
  text,
  children,
  large = false,
  prose = large,
}: {
  name: 'Before' | 'Now' | 'New';
  text: string;
  children?: ReactNode;
  large?: boolean;
  prose?: boolean | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h3
        className={cn(
          'font-semibold',
          large ? 'text-section' : 'text-ui',
          name === 'Before' && 'text-muted-foreground',
        )}
      >
        {name}
      </h3>
      <p
        className={cn(
          'max-w-reading text-pretty',
          prose ? 'text-prose' : 'text-ui',
          name === 'Before' && 'text-foreground-2',
        )}
      >
        <RichText text={text} />
      </p>
      {children}
    </div>
  );
}

function CodeBox({
  side,
  path,
  children,
}: {
  side?: 'Before' | 'Now';
  path: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border">
      <div className="flex min-h-8 items-center gap-2 border-b bg-muted/50 px-3 text-caption text-muted-foreground">
        {side && <span className="font-medium text-foreground">{side}</span>}
        <TruncatedText className="min-w-0 font-mono" cut="start" text={path} />
      </div>
      {children}
    </div>
  );
}

const changesBothSides = (patch: string) =>
  /^-(?!-- )/m.test(patch) && /^\+(?!\+\+ )/m.test(patch);

export function Code({
  wide,
  excerpt,
  ...rest
}: Omit<ComponentProps<typeof ExcerptCode>, 'split'> & { wide: boolean }) {
  if (!excerpt.old)
    return (
      <CodeBox path={excerpt.path}>
        <ExcerptCode
          {...rest}
          excerpt={excerpt}
          split={wide && changesBothSides(excerpt.patch)}
        />
      </CodeBox>
    );
  return (
    <div
      className={cn('grid items-start gap-x-8 gap-y-3', wide && 'grid-cols-2')}
    >
      <CodeBox side="Before" path={excerpt.old.path}>
        <ExcerptCode
          {...rest}
          turns={[]}
          excerpt={{ ...excerpt, ...excerpt.old, side: 'old', notes: [] }}
          split={false}
        />
      </CodeBox>
      <CodeBox side="Now" path={excerpt.path}>
        <ExcerptCode {...rest} excerpt={excerpt} split={false} />
      </CodeBox>
    </div>
  );
}

export function StepSides({
  document,
  run,
  stop,
  wide,
}: Omit<Source, 'content'> & { stop: WalkthroughStop; wide: boolean }) {
  const { point } = stop;
  const { before, now } = stop.sides ?? {
    before: undefined,
    now: stop.summary,
  };
  const media = (item: WalkthroughMedia | undefined) =>
    item && (
      <ComparedPicture
        scope={document.scope}
        context={document.context}
        run={run}
        item={item}
        video={item.video}
        height="max-h-72"
      />
    );
  if (point && point.kind !== 'changed')
    return (
      <p className="max-w-reading text-prose text-pretty">
        <RichText text={now} />
      </p>
    );
  if (before === undefined)
    return (
      <Side name="New" text={now} prose>
        {media(point?.now)}
      </Side>
    );
  return (
    <div
      className={cn(
        'grid gap-x-8 gap-y-3',
        wide && 'grid-cols-2 gap-y-1.5 *:row-span-3 *:grid *:grid-rows-subgrid',
      )}
    >
      <Side name="Before" text={before} prose={point !== undefined}>
        {media(point?.before)}
      </Side>
      <Side name="Now" text={now} prose={point !== undefined}>
        {media(point?.now)}
      </Side>
    </div>
  );
}

export function Step({
  document,
  run,
  content,
  step,
  code,
  branch,
  wide,
}: Source & {
  step: number;
  code: ReviewCodeFiles;
  branch: ComparedBranch | undefined;
  wide: boolean;
}) {
  const [whole, setWhole] = useState(false);
  const stop = content.stops[step - 1]!;
  const owner: ConversationScope = { ...document, run };
  const { view } = useConversations(owner);
  const { onLines, below } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const { attention } = stop;
  const files = reviewCodeCount(code);
  const numbered = content.stops.length > 1;
  return (
    <article
      data-step={step}
      aria-label={plainText(stop.title)}
      className={cn('flex min-w-0 flex-col gap-4', numbered && 'border-t pt-6')}
    >
      <h2
        tabIndex={-1}
        className="flex items-start gap-3 text-section font-semibold text-pretty outline-none"
      >
        {numbered && <StepNumber step={step} large />}
        <span className="max-w-reading min-w-0">
          <RichText text={stop.title} />
        </span>
      </h2>
      <StepSides document={document} run={run} stop={stop} wide={wide} />
      {attention && !attention.decision && <StepWarning {...attention} />}
      {attention?.decision && (
        <StepCall
          owner={owner}
          step={step}
          note={attention.note}
          label={attentionLabel(attention)}
          decision={attention.decision}
        />
      )}
      {!whole &&
        stop.excerpts.map((excerpt, index) => (
          <Code
            key={index}
            document={document}
            owner={owner}
            title={stop.title}
            excerpt={excerpt}
            turns={onLines[index]!}
            wide={wide}
          />
        ))}
      {files > 0 && (
        <Button
          variant="link"
          size="flush"
          className="self-start"
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
        >
          {whole
            ? 'Show only the lines that matter'
            : `Show the full diff${files > 1 ? ` of ${files} files` : ''}`}
        </Button>
      )}
      {whole && (
        <ReviewCode
          document={document}
          entry={`review:whole-${step}`}
          code={code}
          branch={branch}
          eager
          label={plainText(stop.title)}
        />
      )}
      {below.map((turn) => (
        <ConversationTurn
          key={turn.message.id}
          owner={owner}
          turn={turn}
          stepTitle={plainText(stop.title)}
        />
      ))}
    </article>
  );
}
