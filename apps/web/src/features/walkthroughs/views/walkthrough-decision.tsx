import { CheckIcon, CircleAlertIcon, EyeIcon } from 'lucide-react';
import {
  DECIDING,
  NEEDS_A_COMMIT,
  attentionLabel,
  callState,
  decidedOption,
  type StepAttention,
  type StepDecision,
} from '@porcelain/client/walkthroughs/rules';
import { absoluteTime } from '@porcelain/client/history/rules';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { useDecideCall } from '../commands/conversations';
import type { ConversationScope } from '../queries/conversations';
import { RichText } from './rich-text';

type Target = { owner: ConversationScope; step: number };

export function StepWarning(attention: StepAttention) {
  return (
    <p
      role="note"
      className="flex max-w-reading items-start gap-2 rounded-lg border border-warn-border bg-warn-soft px-3 py-2 text-ui text-pretty text-foreground-2"
    >
      <EyeIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warn" />
      <span className="min-w-0">
        <span className="font-medium text-warn">
          {attentionLabel(attention)}:
        </span>{' '}
        <RichText text={attention.note} />
      </span>
    </p>
  );
}

export function StepCall({
  label,
  note,
  decision,
  ...target
}: Target & { label: string; note: string; decision: StepDecision }) {
  return (
    <section
      id="walkthrough-call"
      tabIndex={-1}
      aria-label={label}
      className="flex max-w-reading flex-col gap-2 rounded-lg border border-warn-border bg-warn-soft px-4 py-3 outline-none"
    >
      <p className="flex items-center gap-1.5 text-caption font-medium text-warn">
        <EyeIcon aria-hidden className="size-3.5" />
        {label}
      </p>
      <h3 className="text-card-title font-semibold text-pretty">
        <RichText text={decision.question} />
      </h3>
      <p className="text-ui text-pretty text-foreground-2">
        <RichText text={note} />
      </p>
      <Choices {...target} decision={decision} />
    </section>
  );
}

function Choices({
  owner,
  step,
  decision,
}: Target & { decision: StepDecision }) {
  const {
    decision: recorded,
    ready,
    pending,
    failure,
    decide,
  } = useDecideCall(owner, step);
  const writeBlock = useWorkspaceWriteBlock(owner.context);
  const disabled = pending || Boolean(writeBlock) || !ready;
  const state = callState(decision, recorded);
  return (
    <div className="flex flex-col gap-2">
      {decision.options.length > 0 && (
        <ul className="flex flex-col divide-y rounded-md border bg-card">
          {decision.options.map(({ label, effect, implemented }) => (
            <li key={label} className="flex items-start gap-3 px-3 py-2">
              <div className="min-w-0 flex-1 text-ui">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <RichText text={label} />
                  {implemented && (
                    <Badge variant="outline">In this change</Badge>
                  )}
                </p>
                {effect && (
                  <p className="text-pretty text-muted-foreground">
                    <RichText text={effect} />
                  </p>
                )}
              </div>
              {recorded === undefined ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  aria-label={`Choose ${label}`}
                  aria-description={writeBlock}
                  onClick={() => decide(true, label)}
                >
                  Choose
                </Button>
              ) : (
                recorded.option === label && (
                  <CheckIcon
                    aria-label="Chosen"
                    className="mt-0.5 size-4 shrink-0 text-add-fg"
                  />
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {recorded ? (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui"
        >
          {state === 'needs-commit' ? (
            <CircleAlertIcon
              aria-hidden
              className="size-3.5 shrink-0 text-warn"
            />
          ) : (
            <CheckIcon aria-hidden className="size-3.5 shrink-0 text-add-fg" />
          )}
          <span className="font-medium">{decidedOption(recorded)}</span>
          <time
            dateTime={recorded.decidedAt}
            className="text-caption text-muted-foreground"
          >
            {absoluteTime(recorded.decidedAt)}
          </time>
          <Button
            variant="link"
            size="sm"
            disabled={disabled}
            aria-description={writeBlock}
            onClick={() => decide(false)}
          >
            Undo
          </Button>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {decision.options.length === 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              aria-description={writeBlock}
              onClick={() => decide(true)}
            >
              Mark decided
            </Button>
          )}
          <p className="text-caption text-muted-foreground">{DECIDING}</p>
        </div>
      )}
      {state === 'needs-commit' && (
        <p className="text-caption text-warn">{NEEDS_A_COMMIT}</p>
      )}
      {failure && (
        <p role="alert" className="text-caption text-destructive">
          {failure}
        </p>
      )}
    </div>
  );
}
