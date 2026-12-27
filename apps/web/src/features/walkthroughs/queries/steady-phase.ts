import { useState, useSyncExternalStore } from 'react';
import type { walkthroughPhase } from '@porcelain/client/walkthroughs/rules';

type Phase = ReturnType<typeof walkthroughPhase>;

const runOf = (phase: Phase | undefined) =>
  phase === undefined || phase.kind === 'unwritten' ? undefined : phase.run;

function moves(shown: Phase | undefined, next: Phase | undefined) {
  return shown?.kind !== next?.kind || runOf(shown)?.id !== runOf(next)?.id;
}

function isWriting(root: HTMLElement | null) {
  const boxes = root?.querySelectorAll<HTMLTextAreaElement>(
    '[data-comment-composer] textarea',
  );
  return [...(boxes ?? [])].some(
    (box) => box === document.activeElement || box.value.trim() !== '',
  );
}

const never = () => () => undefined;

export function useSteadyPhase(
  next: Phase | undefined,
  root: HTMLElement | null,
) {
  const writing = useSyncExternalStore(never, () => isWriting(root));
  const [shown, setShown] = useState(next);
  const [held, setHeld] = useState(false);
  const moved = moves(shown, next);
  const previous = runOf(shown);
  const finished =
    moved &&
    next?.kind === 'ready' &&
    previous !== undefined &&
    previous.branch === next.run.branch &&
    (held || writing)
      ? next
      : undefined;
  if (moved && !finished) setShown(next);
  if (held !== Boolean(finished)) setHeld(Boolean(finished));
  if (!finished) return { phase: next, open: undefined };
  const phase: Phase =
    shown?.kind === 'ready'
      ? { ...shown, attempt: finished.run, freshness: 'unknown' }
      : { kind: 'writing', run: finished.run };
  return { phase, open: () => setShown(finished) };
}
