import { absoluteTime } from '@porcelain/client/history/rules';
import {
  attentionLabel,
  callState,
  decidedOption,
  DECIDING,
  NEEDS_A_COMMIT,
  type StepAttention,
  type StepDecision,
} from '@porcelain/client/walkthroughs/rules';
import { Badge } from '../../../components/ui/badge';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';
import { useWritesBlocked } from '../../access';
import { useDecideCall } from '../commands/conversations';
import type { ConversationOwner } from '../queries/conversations';

type Target = { owner: ConversationOwner; step: number };

export function StepCall({
  attention,
  ...target
}: Target & { attention: StepAttention }) {
  const { decision, note } = attention;
  const label = attentionLabel(attention);
  return (
    <Card variant="warning" gap={2} padding={4} accessibilityLabel={label}>
      {decision ? (
        <RichText text={decision.question} variant="headline" />
      ) : (
        <Text variant="caption" weight="medium" tone="warn">
          {label}
        </Text>
      )}
      <RichText text={note} variant="secondary" />
      {decision ? <Choices {...target} decision={decision} /> : null}
    </Card>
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
  const blocked = useWritesBlocked(owner.workspace.connection.environmentId);
  const disabled = pending || blocked || !ready;
  const state = callState(decision, recorded);
  return (
    <Box gap={3}>
      {decision.options.map(({ label, effect, implemented }) => (
        <Box key={label} className="flex-row items-start" gap={3}>
          <Box className="min-w-0 flex-1" gap={0.5}>
            <RichText text={label} variant="secondary" weight="medium" />
            {effect ? (
              <RichText text={effect} variant="caption" tone="muted" />
            ) : null}
            {implemented ? (
              <Badge label="In this change" variant="outline" />
            ) : null}
          </Box>
          {recorded === undefined ? (
            <Button
              label="Choose"
              accessibilityLabel={`Choose ${label}`}
              variant="tonal"
              size="sm"
              disabled={disabled}
              onPress={() => decide(true, label)}
            />
          ) : null}
          {recorded?.option === label ? (
            <Icon name="check" tone="add" size="small" />
          ) : null}
        </Box>
      ))}
      {recorded ? (
        <Box
          className="flex-row flex-wrap items-center"
          gap={2}
          accessibilityLiveRegion="polite"
        >
          <Icon
            name={state === 'needs-commit' ? 'warning' : 'check'}
            tone={state === 'needs-commit' ? 'warn' : 'add'}
            size="small"
          />
          <Text variant="secondary" weight="medium" className="shrink">
            {decidedOption(recorded)}
          </Text>
          <Text variant="caption" tone="muted">
            {absoluteTime(recorded.decidedAt)}
          </Text>
          <Button
            label="Undo"
            variant="plain"
            size="sm"
            disabled={disabled}
            onPress={() => decide(false)}
          />
        </Box>
      ) : (
        <Box gap={2} className="items-start">
          {decision.options.length === 0 ? (
            <Button
              label="Mark decided"
              variant="tonal"
              size="sm"
              disabled={disabled}
              onPress={() => decide(true)}
            />
          ) : null}
          <Text variant="caption" tone="muted">
            {DECIDING}
          </Text>
        </Box>
      )}
      {state === 'needs-commit' ? (
        <Text variant="caption" tone="warn">
          {NEEDS_A_COMMIT}
        </Text>
      ) : null}
      {failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {failure}
        </Text>
      ) : null}
    </Box>
  );
}
