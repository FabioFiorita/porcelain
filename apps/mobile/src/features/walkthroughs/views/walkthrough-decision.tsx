import { Fragment } from 'react';
import {
  NEEDS_A_COMMIT,
  callChoices,
  callDeciding,
  callState,
  decidedOption,
  type WalkthroughComparison,
} from '@porcelain/client/walkthroughs/rules';
import { absoluteTime } from '@porcelain/client/history/rules';
import { Badge } from '../../../components/ui/badge';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Icon } from '../../../components/ui/icon';
import { Text } from '../../../components/ui/text';
import { useWritesBlocked } from '../../access';
import { useDecideCall } from '../commands/conversations';
import { ComparisonTable } from './walkthrough-blocks';
import type { ConversationOwner } from '../queries/conversations';

export function CallDecision({
  owner,
  step,
  index,
  comparison,
}: {
  owner: ConversationOwner;
  step: number;
  index: number;
  comparison: WalkthroughComparison | undefined;
}) {
  const { decision, ready, pending, failure, decide } = useDecideCall(
    owner,
    step,
    index,
  );
  const blocked = useWritesBlocked(owner.workspace.connection.environmentId);
  const disabled = pending || blocked || !ready;
  const choices = callChoices(comparison);
  const state = callState(comparison, decision);
  return (
    <Box gap={2}>
      {comparison ? (
        <ComparisonTable
          comparison={comparison}
          actions={
            decision
              ? undefined
              : choices.map(({ option, implemented, effect }) => (
                  <Fragment key={option}>
                    <Button
                      label="Choose"
                      accessibilityLabel={[
                        `Choose ${option}`,
                        implemented ? 'In this change' : undefined,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      variant="tonal"
                      size="sm"
                      className="self-start"
                      disabled={disabled}
                      onPress={() => decide(true, option)}
                    />
                    {implemented ? (
                      <Badge label="In this change" variant="outline" />
                    ) : null}
                    {effect ? (
                      <Text variant="caption" tone="muted">
                        {effect}
                      </Text>
                    ) : null}
                  </Fragment>
                ))
          }
        />
      ) : null}
      {decision ? (
        <Box
          className="flex-row flex-wrap items-center"
          gap={2}
          accessibilityLiveRegion="polite"
        >
          {state === 'needs-commit' ? (
            <Icon name="warning" tone="warn" size="small" />
          ) : (
            <Icon name="check" tone="add" size="small" />
          )}
          <Text variant="secondary" weight="medium">
            {decidedOption(decision)}
          </Text>
          <Text variant="caption" tone="muted">
            {absoluteTime(decision.decidedAt)}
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
        <Box gap={2}>
          {choices.length > 0 ? null : (
            <Button
              label="Mark decided"
              variant="tonal"
              size="sm"
              disabled={disabled}
              onPress={() => decide(true)}
            />
          )}
          <Text variant="caption" tone="muted">
            {callDeciding(comparison)}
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
