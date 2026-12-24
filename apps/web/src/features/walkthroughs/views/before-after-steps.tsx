import { useState } from 'react';
import { useHotkey } from '@tanstack/react-hotkeys';
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import {
  plainText,
  type WalkthroughContent,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import type { DocumentProps } from '@/features/workspace/index';
import { cn } from '@/shared/lib/utils';
import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { TruncatedText } from '@/shared/views/truncated-text';
import { RichText } from './rich-text';
import { StepButton } from './step-button';

const BAR_HEIGHT = 44;

type Steps = {
  stops: readonly WalkthroughStop[];
  onSelect: (step: number) => void;
};

export function scrollInPage(target: Element, below = BAR_HEIGHT - 1) {
  const root = target.closest('[data-review-scroll]');
  root?.scrollBy({
    top:
      target.getBoundingClientRect().top -
      root.getBoundingClientRect().top -
      below,
  });
}

export function useStepPosition(total: number) {
  const [steps, setSteps] = useState<HTMLElement | null>(null);
  const [current, setCurrent] = useState(0);
  const track = (element: HTMLElement | null) => {
    const root = element?.closest('[data-review-scroll]');
    if (!element || !root) return;
    setSteps(element);
    const locate = () => {
      const line = root.getBoundingClientRect().top + BAR_HEIGHT;
      const passed = [...element.querySelectorAll('[data-step]')].filter(
        (step) => step.getBoundingClientRect().top <= line,
      ).length;
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 1;
      setCurrent((shown) => (atEnd ? Math.max(shown, passed) : passed));
    };
    root.addEventListener('scroll', locate, { passive: true });
    return () => root.removeEventListener('scroll', locate);
  };
  const goTo = (step: number) => {
    if (step < 1 || step > total) return;
    const target = steps?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    setCurrent(step);
    if (!target) return;
    scrollInPage(target);
    target.querySelector('h2')?.focus({ preventScroll: true });
  };
  return { current, goTo, track };
}

export function StepNumber({
  step,
  large = false,
}: {
  step: number;
  large?: boolean;
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border tabular-nums',
        large
          ? 'size-7 border-foreground text-ui'
          : 'size-5 text-2xs text-muted-foreground',
      )}
    >
      {step}
    </span>
  );
}

export function StepContents({
  content,
  onSelect,
}: {
  content: WalkthroughContent;
  onSelect: (step: number) => void;
}) {
  const { stops } = content;
  return (
    <nav aria-label="Steps" className="flex flex-col gap-1.5">
      <h2 className="text-ui font-semibold">In {stops.length} steps</h2>
      <ol className="-mx-2 flex max-w-reading flex-col">
        {stops.map((stop, index) => (
          <li key={index}>
            <button
              type="button"
              aria-label={`Step ${index + 1}: ${plainText(stop.title)}`}
              onClick={() => onSelect(index + 1)}
              className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-ui hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <StepNumber step={index + 1} />
              <span className="min-w-0 text-pretty">
                <RichText text={stop.title} />
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function StepKeys({ onMove }: { onMove: (delta: 1 | -1) => void }) {
  const move =
    (delta: 1 | -1) =>
    ({ target }: KeyboardEvent) => {
      const popup =
        target instanceof Element &&
        target.closest('[role="dialog"], [role="menu"]');
      if (!popup) onMove(delta);
    };
  useHotkey('J', move(1), { ignoreInputs: true });
  useHotkey('K', move(-1), { ignoreInputs: true });
  return null;
}

export function StepBar({
  document,
  stops,
  current,
  onSelect,
}: Steps & { document: DocumentProps; current: number }) {
  const { interaction } = document;
  const hotkeys =
    useHotkeysEnabled() && interaction.active && interaction.hidden !== true;
  const stop = stops[current - 1];
  return (
    <>
      {hotkeys && <StepKeys onMove={(delta) => onSelect(current + delta)} />}
      <div className="sticky top-0 z-10 h-0">
        {stop && (
          <div
            role="group"
            aria-label="Step navigation"
            className="-mx-4 flex h-11 items-center gap-3 border-b bg-card px-4 text-ui @2xl/pane:-mx-8 @2xl/pane:px-8"
          >
            <p className="shrink-0 text-muted-foreground tabular-nums">
              Step {current} of {stops.length}
            </p>
            <TruncatedText
              className="min-w-0 flex-1 font-medium"
              text={plainText(stop.title)}
            />
            <span className="flex shrink-0 items-center gap-1">
              <StepButton
                label="Previous step"
                shortcut="K"
                icon={<ArrowUpIcon />}
                disabled={current === 1}
                onClick={() => onSelect(current - 1)}
              />
              <StepButton
                label="Next step"
                shortcut="J"
                icon={<ArrowDownIcon />}
                disabled={current === stops.length}
                onClick={() => onSelect(current + 1)}
              />
            </span>
          </div>
        )}
      </div>
    </>
  );
}
