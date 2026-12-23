import { CheckIcon } from 'lucide-react';
import {
  callState,
  plainText,
  stepFilesLabel,
  stopPaths,
  type WalkthroughContent,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { cn } from '@/shared/lib/utils';
import {
  useConversations,
  type ConversationScope,
} from '../queries/conversations';
import { RichText } from './rich-text';

const CALL_TEXT = {
  open: 'Your call',
  'needs-commit': 'Needs a commit',
  decided: 'Decided',
} as const;

function StepFlag({
  stop,
  recorded,
}: {
  stop: WalkthroughStop;
  recorded: Parameters<typeof callState>[1];
}) {
  const { attention } = stop;
  if (!attention) return null;
  const state = attention.decision && callState(attention.decision, recorded);
  return (
    <span
      className={cn(
        'font-medium',
        state === 'decided' ? 'text-muted-foreground' : 'text-warn',
      )}
    >
      {state ? CALL_TEXT[state] : 'Look closely'}
    </span>
  );
}

export function StepList({
  content,
  current,
  isDone,
  owner,
  onSelect,
}: {
  content: WalkthroughContent;
  current: number;
  isDone: (step: number) => boolean;
  owner: ConversationScope;
  onSelect: (step: number) => void;
}) {
  const { view } = useConversations(owner);
  return (
    <nav aria-label="Steps">
      <ol className="-mx-2 flex flex-col gap-0.5">
        {content.stops.map((stop, index) => {
          const step = index + 1;
          const done = isDone(step);
          const active = current === step;
          return (
            <li key={step}>
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                aria-label={`Step ${step}: ${plainText(stop.title)}${done ? ', reviewed' : ''}`}
                onClick={() => onSelect(step)}
                className={cn(
                  'flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  active ? 'bg-muted' : 'hover:bg-muted/50',
                )}
              >
                <span
                  className={cn(
                    'mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-2xs tabular-nums',
                    done
                      ? 'border-transparent bg-add-bg text-add-fg'
                      : active
                        ? 'border-foreground font-medium text-foreground'
                        : 'text-muted-foreground',
                  )}
                >
                  {done ? <CheckIcon aria-hidden className="size-3" /> : step}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span
                    className={cn(
                      'text-ui text-pretty',
                      active ? 'font-medium' : 'text-foreground-2',
                    )}
                  >
                    <RichText text={stop.title} />
                  </span>
                  <span className="flex flex-wrap gap-x-1.5 text-caption text-muted-foreground">
                    <StepFlag
                      stop={stop}
                      recorded={view?.decisions.find(
                        (entry) => entry.step === step,
                      )}
                    />
                    {stepFilesLabel(stopPaths(stop).length)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ReviewedCount({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-caption text-muted-foreground tabular-nums">
        {done} of {total} {total === 1 ? 'file' : 'files'} reviewed
      </p>
      <div aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-add-fg"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
