import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useHotkey } from '@tanstack/react-hotkeys';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
} from 'lucide-react';
import {
  nextStepLabel,
  reviewFilesLabel,
  type ReviewCode,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import {
  useWalkthroughReading,
  type DocumentProps,
} from '@/features/workspace/index';
import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { cn } from '@/shared/lib/utils';
import { arriveOnPress } from '@/shared/lib/motion';
import { BarAction } from '@/shared/workspace/bar-action';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useGuideReview, type FileReview } from '../queries/review';
import { StepButton } from './step-button';
import { ReviewedCount, StepList } from './walkthrough-rail';
import { CopyStep } from './walkthrough-step';

function scrollsSideways(target: Element, root: Element) {
  for (
    let element: Element | null = target;
    element && element !== root;
    element = element.parentElement
  )
    if (
      element.scrollWidth > element.clientWidth &&
      /auto|scroll/.test(getComputedStyle(element).overflowX)
    )
      return true;
  return false;
}

function GuideKeys({
  root,
  onMove,
  onReviewed,
  onComment,
}: {
  onReviewed: () => void;
  root: HTMLElement | null;
  onMove: (delta: 1 | -1) => void;
  onComment: () => void;
}) {
  const arrow = (delta: 1 | -1) => (event: KeyboardEvent) => {
    const { target } = event;
    if (event.defaultPrevented || !(target instanceof Element)) return;
    const reading =
      target === document.body ||
      (root?.contains(target) === true && !scrollsSideways(target, root));
    if (reading) onMove(delta);
  };
  const letter =
    (delta: 1 | -1) =>
    ({ target }: KeyboardEvent) => {
      const popup =
        target instanceof Element &&
        target.closest('[role="dialog"], [role="menu"]');
      if (!popup) onMove(delta);
    };
  const quiet = { ignoreInputs: true, preventDefault: false };
  useHotkey('J', letter(1), { ignoreInputs: true });
  useHotkey('K', letter(-1), { ignoreInputs: true });
  useHotkey('ArrowRight', arrow(1), quiet);
  useHotkey('ArrowLeft', arrow(-1), quiet);
  useHotkey(SHORTCUTS.toggleReviewed, onReviewed, { ignoreInputs: true });
  useHotkey(SHORTCUTS.comment, onComment, {
    ignoreInputs: true,
    preventDefault: true,
  });
  return null;
}

function startAtTop(element: HTMLElement | null) {
  element?.closest('[data-review-scroll]')?.scrollTo({ top: 0 });
}

export function WalkthroughGuide({
  document,
  run,
  content,
  about,
  source,
  banner,
  review,
  steps,
  step: stepView,
  end,
}: {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
  about: ReactNode;
  source: ReactNode;
  banner: ReactNode;
  review: FileReview;
  steps: readonly ReviewCode[];
  step: (step: number) => ReactNode;
  end: (onOpen: (step: number) => void) => ReactNode;
}) {
  const total = content.stops.length;
  const { reading, goTo: save } = useWalkthroughReading(
    document.scope.worktreeId,
    run.id,
    total,
  );
  const [listOpen, setListOpen] = useState(false);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const { step } = reading;
  const reviewing = useGuideReview(review, steps, step);
  const files = reviewing.steps[step - 1] ?? { done: 0, total: 0, left: 0 };
  const isDone = (at: number) => {
    const progress = reviewing.steps[at - 1];
    return progress && progress.total > 0
      ? progress.left === 0
      : reading.read.includes(at);
  };
  const goTo = (target: number) => {
    if (target < 1 || target > total) return;
    flushSync(() => {
      save(target);
      setListOpen(false);
    });
    const title = root?.querySelector<HTMLElement>('#walkthrough-step');
    title?.focus({ preventScroll: true });
    arriveOnPress(title?.closest('article'));
  };
  const comment = () => {
    const box = root?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label^="Comment on this step"]',
    );
    box?.scrollIntoView({ block: 'center' });
    box?.focus();
  };
  const hotkeys =
    useHotkeysEnabled() &&
    document.interaction.active &&
    document.interaction.hidden !== true;
  const next = nextStepLabel(content.stops, step);
  const cannotMark = reviewing.writeBlock !== undefined;
  const marks = files.left > 0 && !(next && cannotMark);
  return (
    <div
      ref={setRoot}
      aria-keyshortcuts="J K R C"
      className="mx-auto grid w-full max-w-400 grid-cols-[minmax(0,1fr)] gap-x-8 px-4 pb-12 @2xl/pane:px-6 @4xl:grid-cols-[--spacing(68)_minmax(0,1fr)] @4xl:grid-rows-[auto_1fr]"
    >
      {hotkeys && (
        <GuideKeys
          root={root}
          onMove={(delta) => goTo(step + delta)}
          onReviewed={reviewing.toggle}
          onComment={comment}
        />
      )}
      <div
        role="group"
        aria-label="Step navigation"
        className="sticky top-0 z-10 -mx-4 flex h-11 items-center gap-1 border-b bg-card px-4 @2xl/pane:-mx-6 @2xl/pane:px-6 @4xl:col-start-2 @4xl:mx-0 @4xl:px-0"
      >
        <Button
          variant="ghost"
          aria-expanded={listOpen}
          className="-ml-2 @4xl:hidden"
          onClick={() => setListOpen(!listOpen)}
        >
          Step {step} of {total}
          <ChevronDownIcon
            aria-hidden
            className={cn(
              'transition-transform duration-base',
              listOpen && 'rotate-180',
            )}
          />
        </Button>
        <p className="hidden text-caption text-muted-foreground tabular-nums @4xl:block">
          Step {step} of {total}
        </p>
        <span className="ml-auto flex items-center gap-1">
          {files.total > 0 && (
            <BarAction
              label="Reviewed"
              description={
                reviewing.writeBlock ??
                (files.left === 0
                  ? "Mark this step's files unreviewed"
                  : "Mark this step's files reviewed")
              }
              variant="outline"
              icon={CheckIcon}
              shortcut={SHORTCUTS.toggleReviewed}
              pressed={files.left === 0}
              disabled={reviewing.disabled}
              onClick={reviewing.toggle}
            />
          )}
          <CopyStep
            document={document}
            run={run}
            content={content}
            step={step}
          />
          <StepButton
            label="Previous step"
            shortcut="K"
            icon={<ArrowUpIcon />}
            disabled={step === 1}
            onClick={() => goTo(step - 1)}
          />
          <StepButton
            label="Next step"
            shortcut="J"
            icon={<ArrowDownIcon />}
            disabled={step === total}
            onClick={() => goTo(step + 1)}
          />
        </span>
      </div>
      <aside className="-mx-2 flex min-w-0 flex-col gap-5 px-2 pt-5 @4xl:sticky @4xl:top-0 @4xl:col-start-1 @4xl:row-span-2 @4xl:row-start-1 @4xl:max-h-[calc(100dvh-(--spacing(28)))] @4xl:self-start @4xl:overflow-y-auto @4xl:pb-5">
        <div className={cn(step > 1 && 'hidden @4xl:block')}>{about}</div>
        <div
          className={cn('flex flex-col gap-3', !listOpen && 'hidden @4xl:flex')}
        >
          <ReviewedCount {...reviewing.progress} />
          <StepList
            content={content}
            current={step}
            isDone={isDone}
            owner={{ ...document, run }}
            onSelect={goTo}
          />
          <div className="border-t pt-3">{source}</div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col gap-6 pt-6 @4xl:col-start-2 @4xl:row-start-2">
        {banner}
        <div
          key={step}
          ref={startAtTop}
          className="flex min-w-0 flex-col gap-8 **:data-comment-composer:scroll-mb-18"
        >
          {stepView(step)}
          {(next || files.left > 0) && (
            <footer className="sticky bottom-0 z-10 -mb-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t bg-card py-3">
              {next && (
                <p className="min-w-0 flex-1 text-ui text-muted-foreground">
                  {next}
                </p>
              )}
              <Button
                size="lg"
                disabled={marks && reviewing.disabled}
                aria-description={reviewing.writeBlock}
                onClick={() => {
                  if (marks) reviewing.toggle();
                  goTo(step + 1);
                }}
              >
                {marks ? reviewFilesLabel(files.left) : 'Continue'}
              </Button>
            </footer>
          )}
          {!next && end(goTo)}
        </div>
      </div>
    </div>
  );
}
