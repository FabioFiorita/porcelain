import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useHotkey } from '@tanstack/react-hotkeys';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react';
import {
  nextScreenLabel,
  plainText,
  screenPlace,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { Tour, TourScreen, TourStop, TourStops } from '@/components/ui/tour';
import type { DocumentProps } from '@/features/workspace/index';
import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { useWalkthroughScreen } from '../store';
import { StepButton } from './step-button';

export type GoTo = (step: number) => void;

function TourKeys({
  onMove,
  onComment,
}: {
  onMove: (delta: 1 | -1) => void;
  onComment: () => void;
}) {
  const arrow = (delta: 1 | -1) => (event: KeyboardEvent) => {
    if (!event.defaultPrevented) onMove(delta);
  };
  const quiet = { ignoreInputs: true, preventDefault: false };
  useHotkey('J', () => onMove(1), { ignoreInputs: true });
  useHotkey('K', () => onMove(-1), { ignoreInputs: true });
  useHotkey('ArrowRight', arrow(1), quiet);
  useHotkey('ArrowLeft', arrow(-1), quiet);
  useHotkey(SHORTCUTS.comment, onComment, {
    ignoreInputs: true,
    preventDefault: true,
  });
  return null;
}

export function WalkthroughTour({
  run,
  stops,
  props,
  overview,
  step,
  wrapUp,
}: {
  run: string;
  stops: readonly WalkthroughStop[];
  props: DocumentProps;
  overview: (tour: { start: ReactNode; goTo: GoTo }) => ReactNode;
  step: (step: number) => ReactNode;
  wrapUp: (goTo: GoTo) => ReactNode;
}) {
  const [current, setCurrent] = useWalkthroughScreen(run);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const total = stops.length;
  const last = total + 1;
  const show = (screen: number) => {
    flushSync(() => setCurrent(Math.min(Math.max(screen, 0), last)));
    root?.closest('[data-review-scroll]')?.scrollTo({ top: 0 });
  };
  const goTo = (screen: number) => {
    show(screen);
    root
      ?.querySelector<HTMLElement>('[data-screen-title]')
      ?.focus({ preventScroll: true });
  };
  const comment = () => {
    if (current === 0) goTo(1);
    const box = root?.querySelector<HTMLTextAreaElement>(
      'article textarea[aria-label^="Comment on this step"]',
    );
    box?.scrollIntoView({ block: 'center' });
    box?.focus();
  };
  const hotkeys =
    useHotkeysEnabled() &&
    props.interaction.active &&
    props.interaction.hidden !== true;
  const next = (
    <Button size="lg" onClick={() => goTo(current + 1)}>
      {nextScreenLabel(current, stops)}
      <ArrowRightIcon data-icon="inline-end" />
    </Button>
  );
  const screens = [
    overview({ start: next, goTo }),
    ...stops.map((_, index) => step(index + 1)),
    wrapUp(goTo),
  ];
  return (
    <Tour
      ref={setRoot}
      value={String(current)}
      onValueChange={(value) => show(Number(value))}
      aria-keyshortcuts="J K C"
    >
      {hotkeys && (
        <TourKeys
          onMove={(delta) => goTo(current + delta)}
          onComment={comment}
        />
      )}
      <nav
        aria-label="Step navigation"
        className="sticky top-0 z-10 -mx-4 flex h-11 items-center gap-3 border-b bg-card px-4 @2xl/pane:-mx-6 @2xl/pane:px-6"
      >
        <p className="shrink-0 text-caption text-muted-foreground tabular-nums">
          {screenPlace(current, total)}
        </p>
        <TourStops aria-label="Screens">
          {screens.map((_, index) => {
            const stop = stops[index - 1];
            return (
              <TourStop
                key={index}
                value={String(index)}
                reached={index <= current}
                asks={(stop?.callouts.length ?? 0) > 0}
                title={stop ? plainText(stop.title) : screenPlace(index, total)}
                aria-label={
                  stop
                    ? `Go to step ${index}: ${plainText(stop.title)}`
                    : screenPlace(index, total)
                }
              />
            );
          })}
        </TourStops>
        <span className="flex shrink-0 items-center">
          <StepButton
            label="Previous step"
            shortcut="K"
            icon={<ChevronLeftIcon />}
            disabled={current === 0}
            onClick={() => goTo(current - 1)}
          />
          <StepButton
            label="Next step"
            shortcut="J"
            icon={<ChevronRightIcon />}
            disabled={current === last}
            onClick={() => goTo(current + 1)}
          />
        </span>
      </nav>
      <TourScreen key={current} value={String(current)}>
        <div className="pt-8">{screens[current]}</div>
        {current > 0 && current < last && (
          <div className="flex justify-end pt-6">{next}</div>
        )}
      </TourScreen>
    </Tour>
  );
}
