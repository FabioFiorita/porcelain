import { useState, type ReactNode } from 'react';
import {
  attentionLabel,
  plainText,
  stepTurns,
  stopConversations,
  stopPaths,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { ChangeCounts, type DocumentProps } from '@/features/workspace/index';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { useWide, type Source } from './before-after';
import { Code, StepSides } from './before-after-step';
import { RichText } from './rich-text';
import {
  ConversationTurn,
  WalkthroughConversation,
} from './walkthrough-conversation';
import { StepCall, StepWarning } from './walkthrough-decision';

const SIDES_BESIDE = 440;
const filesText = (count: number) =>
  count === 1 ? '1 file' : `${count} files`;

export function FilesSheet({
  document,
  label,
  title,
  paths,
  counts,
  children,
}: {
  document: DocumentProps;
  label: string;
  title: string;
  paths: readonly string[];
  counts?: { additions: number; deletions: number };
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {label} {filesText(paths.length)}
        {counts && <ChangeCounts counts={counts} />}
      </Button>
      <SheetContent className="data-[side=right]:w-[min(64rem,94vw)] data-[side=right]:sm:max-w-none">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{filesText(paths.length)}</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto border-t p-6">
          {children}
          <section aria-label="Files" className="flex flex-col gap-2">
            <h3 className="text-ui font-semibold">Open a file’s full diff</h3>
            <ul className="-mx-2 flex flex-col">
              {paths.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      document.onOpen({ kind: 'branch-file', path });
                    }}
                    className="flex w-full rounded-md px-2 py-1 text-left font-mono text-caption hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <TruncatedText
                      className="min-w-0"
                      cut="start"
                      text={path}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PointCode({
  document,
  owner,
  stop,
}: {
  document: DocumentProps;
  owner: ConversationScope;
  stop: WalkthroughStop;
}) {
  const { view } = useConversations(owner);
  const { onLines } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const { wide, measure } = useWide();
  return (
    <div ref={measure} className="flex flex-col gap-6">
      {stop.excerpts.map((excerpt, index) => (
        <figure key={index} className="flex flex-col gap-2">
          <figcaption className="text-ui text-pretty">
            <RichText text={excerpt.caption} />
          </figcaption>
          <Code
            document={document}
            owner={owner}
            title={stop.title}
            excerpt={excerpt}
            turns={onLines[index]!}
            wide={wide}
          />
        </figure>
      ))}
    </div>
  );
}

export function PointBody({
  document,
  run,
  content,
  step,
}: Source & { step: number }) {
  const { wide, measure } = useWide(SIDES_BESIDE);
  const [commenting, setCommenting] = useState(false);
  const stop = content.stops[step - 1]!;
  const { attention, point } = stop;
  const owner: ConversationScope = { ...document, run };
  const { view } = useConversations(owner);
  const { below } = stepTurns(
    stop.excerpts,
    stopConversations(view, stop.title),
  );
  const paths = stopPaths(stop);
  const title = plainText(stop.title);
  const asks = point?.kind === 'question';
  return (
    <div ref={measure} className="flex min-w-0 flex-col gap-3">
      <StepSides document={document} run={run} stop={stop} wide={wide} />
      {point?.tryIt && (
        <p className="max-w-reading text-prose text-pretty">
          <span className="font-semibold">Try it: </span>
          <RichText text={point.tryIt} />
        </p>
      )}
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
      <div className="flex flex-wrap items-center gap-2">
        {paths.length > 0 && (
          <FilesSheet
            document={document}
            label="Code in"
            title={title}
            paths={paths}
            {...(point && { counts: point.size })}
          >
            <PointCode document={document} owner={owner} stop={stop} />
          </FilesSheet>
        )}
        {!asks && !commenting && (
          <Button variant="ghost" size="sm" onClick={() => setCommenting(true)}>
            Comment or ask
          </Button>
        )}
      </div>
      {asks || commenting ? (
        <WalkthroughConversation
          owner={owner}
          title={stop.title}
          stepTitle={title}
          turns={below}
          placeholder={
            asks
              ? 'Answer, or ask the agent'
              : 'Comment on this, or ask the agent'
          }
        />
      ) : (
        below.map((turn) => (
          <ConversationTurn
            key={turn.message.id}
            owner={owner}
            turn={turn}
            stepTitle={title}
          />
        ))
      )}
    </div>
  );
}
