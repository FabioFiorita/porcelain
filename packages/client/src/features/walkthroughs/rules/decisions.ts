import type {
  DecideWalkthroughCallRequest,
  WalkthroughContent,
  WalkthroughStop,
} from '@porcelain/contracts/walkthroughs';

export type StepAttention = NonNullable<WalkthroughStop['attention']>;
export type StepDecision = NonNullable<StepAttention['decision']>;
type Recorded = {
  readonly step: number;
  readonly option?: string | undefined;
};

const ATTENTION_LABELS: Record<StepAttention['kind'], string> = {
  tradeoff: 'A tradeoff to weigh',
  contract: 'A contract to check',
  product: 'A product call',
  risk: 'A risk to judge',
  accessibility: 'An accessibility call',
};

export const attentionLabel = ({ kind, decision }: StepAttention) =>
  decision ? `Your call · ${ATTENTION_LABELS[kind]}` : ATTENTION_LABELS[kind];

export const NEEDS_A_COMMIT =
  'Needs a new commit: this change does not do this yet.';
export const DECIDING =
  'Choosing records your call, and Merge stops waiting for it. Porcelain changes no code.';

function needsCommit(decision: StepDecision, option: string | undefined) {
  const { options } = decision;
  return (
    options.some((entry) => entry.implemented) &&
    options.some((entry) => entry.label === option && !entry.implemented)
  );
}

export type CallState = 'open' | 'decided' | 'needs-commit';

export function callState(
  decision: StepDecision,
  recorded: Pick<Recorded, 'option'> | undefined,
): CallState {
  if (!recorded) return 'open';
  return needsCommit(decision, recorded.option) ? 'needs-commit' : 'decided';
}

export function callDecision<D extends Recorded>(
  recorded: readonly D[] | undefined,
  step: number,
): D | undefined {
  return recorded?.find((entry) => entry.step === step);
}

export function walkthroughCalls<D extends Recorded>(
  content: WalkthroughContent,
  recorded: readonly D[] | undefined,
) {
  return content.stops.flatMap((stop, index) => {
    const decision = stop.attention?.decision;
    if (!decision) return [];
    const step = index + 1;
    const decided = callDecision(recorded, step);
    return [{ step, decision, decided, state: callState(decision, decided) }];
  });
}

export function undecidedCallStep(
  content: WalkthroughContent,
  recorded: readonly Recorded[] | undefined,
  failed = false,
): number | 'reading' | 'unreadable' | undefined {
  const calls = walkthroughCalls(content, recorded);
  if (calls.length === 0) return undefined;
  if (!recorded) return failed ? 'unreadable' : 'reading';
  return calls.find((call) => call.state === 'open')?.step;
}

export function callDecisionRequest(input: {
  readonly decided: boolean;
  readonly option?: string | undefined;
}): DecideWalkthroughCallRequest {
  return input.decided
    ? {
        decided: true,
        ...(input.option === undefined ? {} : { option: input.option }),
      }
    : { decided: false };
}

export function decidedOption(decision: {
  readonly option?: string | undefined;
}) {
  return decision.option === undefined
    ? 'Decided'
    : `Decided: ${decision.option}`;
}
