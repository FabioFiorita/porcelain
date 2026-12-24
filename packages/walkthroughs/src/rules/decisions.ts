import type { WalkthroughContent } from '../models/guide.ts';

export function isDecisionAllowed(
  stops: WalkthroughContent['stops'],
  step: number,
  option: string | undefined,
): boolean {
  const decision = stops[step - 1]?.attention?.decision;
  if (decision === undefined) return false;
  return (
    option === undefined ||
    decision.options.some(({ label }) => label === option)
  );
}
