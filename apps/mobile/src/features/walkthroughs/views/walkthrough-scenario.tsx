import { useState } from 'react';
import {
  scenarioParting,
  type ScenarioMoment,
  type StepScenario,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { RichText } from '../../../components/ui/rich-text';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';
import { CapturedExcerpt } from './walkthrough-excerpt';

type Side = 'before' | 'after';

const MARKS = {
  good: { name: 'passed', tone: 'add', label: 'Ends well' },
  bad: { name: 'failed', tone: 'del', label: 'Goes wrong' },
  none: { name: 'pending', tone: 'muted', label: undefined },
} as const;

function Moment({
  moment,
  workspace,
  runId,
  step,
}: {
  moment: ScenarioMoment;
  workspace: Workspace;
  runId: string;
  step: number;
}) {
  const [open, setOpen] = useState(false);
  const mark = MARKS[moment.result ?? 'none'];
  const { anchor } = moment;
  return (
    <Box className="flex-row" paddingX={4} paddingY={2} gap={3}>
      <Icon name={mark.name} tone={mark.tone} size="small" />
      <Box className="min-w-0 flex-1" gap={1}>
        <Box
          gap={1}
          accessible
          accessibilityLabel={[
            `${moment.who}: ${moment.does}`,
            moment.state,
            mark.label,
          ]
            .filter(Boolean)
            .join('. ')}
        >
          <Text variant="caption" weight="medium" tone="muted">
            {moment.who}
          </Text>
          <RichText text={moment.does} variant="secondary" />
          {moment.state ? (
            <RichText text={moment.state} variant="caption" tone="muted" />
          ) : null}
        </Box>
        {anchor?.kind === 'lines' ? (
          <Button
            label={open ? 'Hide the code' : 'See the code'}
            variant="plain"
            size="sm"
            align="start"
            className="-ml-3.5 self-start"
            onPress={() => setOpen(!open)}
          />
        ) : null}
        {open && anchor?.kind === 'lines' ? (
          <CapturedExcerpt
            workspace={workspace}
            runId={runId}
            step={step}
            excerpt={anchor.excerpt}
          />
        ) : null}
      </Box>
    </Box>
  );
}

export function WalkthroughScenario({
  scenario,
  workspace,
  runId,
  step,
}: {
  scenario: StepScenario;
  workspace: Workspace;
  runId: string;
  step: number;
}) {
  const [side, setSide] = useState<Side>('after');
  const parting = scenarioParting(scenario);
  return (
    <Card>
      <Box paddingX={4} paddingY={3} gap={1}>
        <RichText text={scenario.title} variant="secondary" weight="medium" />
        {scenario.before.length > 0 ? (
          <Button
            label={
              side === 'after' ? 'See how it was before' : 'See how it is now'
            }
            variant="plain"
            size="sm"
            align="start"
            className="-ml-3.5 self-start"
            onPress={() => setSide(side === 'after' ? 'before' : 'after')}
          />
        ) : null}
      </Box>
      <Separator />
      <Box paddingY={1}>
        {scenario[side].map((moment, index) => (
          <Box key={`${side}:${index}`}>
            {index === parting ? (
              <Box paddingX={4} paddingY={1}>
                <Text variant="caption" weight="medium" tone="warn">
                  Different from here
                </Text>
              </Box>
            ) : null}
            <Moment
              moment={moment}
              workspace={workspace}
              runId={runId}
              step={step}
            />
          </Box>
        ))}
      </Box>
      <Separator />
      <Box paddingX={4} paddingY={2}>
        <Text variant="caption" tone="muted">
          Worked out from the code, not a recording.
        </Text>
      </Box>
    </Card>
  );
}
