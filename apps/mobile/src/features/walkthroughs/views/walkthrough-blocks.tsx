import { useState, type ReactNode } from 'react';
import {
  type currentWalkthroughChecks,
  recordedCheckNow,
  stepChecksCard,
  type RecordedCheck,
} from '@porcelain/client/projects/rules';
import {
  stepViews,
  type StepBlock,
  type WalkthroughComparison,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { RichText } from '../../../components/ui/rich-text';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';
import { documentHeading } from '../../../shared/rules/document-heading';
import type { Workspace } from '../../projects/index';
import { useChangedFileOpening } from './changed-file-opening';
import type { WalkthroughPull } from '@porcelain/client/walkthroughs';
import { WalkthroughDiagram } from './walkthrough-diagram';
import { WalkthroughProof } from './walkthrough-evidence';
import { CapturedExcerpt } from './walkthrough-excerpt';
import { WalkthroughScenario } from './walkthrough-scenario';

type Files = Extract<StepBlock, { kind: 'files' }>;
type Checks = Extract<StepBlock, { kind: 'checks' }>;

function FileList({
  workspace,
  block,
}: {
  workspace: Workspace;
  block: Files;
}) {
  const opening = useChangedFileOpening(workspace);
  return (
    <Box gap={2}>
      <Card>
        {block.files.map((file, index) => {
          const { title, subtitle } = documentHeading(file.path);
          return (
            <Box key={file.path}>
              {index > 0 ? <Separator /> : null}
              <Item
                size="compact"
                title={title}
                titleNumberOfLines={1}
                description={file.note}
                descriptionNumberOfLines={2}
                accessibilityLabel={`${subtitle ? `${subtitle}/` : ''}${title}: ${file.note}`}
                leading={<Icon name="file" tone="muted" size="small" />}
                {...opening.row(file.path)}
              />
            </Box>
          );
        })}
      </Card>
      {opening.failure}
    </Box>
  );
}

export const RESULT_ICONS = {
  passed: { name: 'check', tone: 'add' },
  failed: { name: 'close', tone: 'del' },
  running: { name: 'refresh', tone: 'muted' },
  none: { name: 'neutral', tone: 'muted' },
} as const;

function CheckRow({
  result,
  live,
}: {
  result: RecordedCheck;
  live: ReturnType<typeof currentWalkthroughChecks>;
}) {
  const now = recordedCheckNow(result, live);
  const icon = RESULT_ICONS[now.tone];
  return (
    <Box
      className="min-h-8 flex-row items-center"
      paddingX={4}
      gap={2}
      accessible
      accessibilityLabel={`${result.name}: ${now.detail}`}
    >
      <Icon name={icon.name} tone={icon.tone} size="small" />
      <Box className="min-w-0 flex-1">
        <Text variant="secondary" numberOfLines={1}>
          {result.name}
        </Text>
      </Box>
      <Text variant="caption" tone="muted">
        {now.detail}
      </Text>
    </Box>
  );
}

function StepChecks({ block, pull }: { block: Checks; pull: WalkthroughPull }) {
  const { checks, live, headline, lead, moved } = stepChecksCard(
    block.checks,
    pull,
  );
  const icon = RESULT_ICONS[headline.tone];
  return (
    <Card>
      <Box
        className="min-h-9 flex-row flex-wrap items-center"
        paddingX={4}
        paddingY={2}
        gap={2}
        accessibilityRole="header"
      >
        <Icon name={icon.name} tone={icon.tone} size="small" />
        <Box className="min-w-0 flex-1" gap={1}>
          <Text variant="secondary" weight="medium">
            {lead}
          </Text>
          {headline.note ? (
            <Text variant="caption" tone="muted">
              {headline.note}
            </Text>
          ) : null}
        </Box>
        {moved && pull ? (
          <Text variant="caption" tone="warn">
            #{pull.number} is now at {moved}
          </Text>
        ) : null}
      </Box>
      <Separator />
      <Box paddingY={1}>
        {checks.results.map((result, index) => (
          <CheckRow
            key={`${result.name}:${index}`}
            result={result}
            live={live}
          />
        ))}
      </Box>
      {checks.more ? (
        <>
          <Separator />
          <Box paddingX={4} paddingY={2}>
            <Text variant="caption" tone="muted">
              More checks on the pull request
            </Text>
          </Box>
        </>
      ) : null}
    </Card>
  );
}

function StepBlockView({
  workspace,
  run,
  step,
  title,
  block,
  pull,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  step: number;
  title: string;
  block: StepBlock;
  pull: WalkthroughPull;
}) {
  switch (block.kind) {
    case 'excerpt':
      return (
        <CapturedExcerpt
          workspace={workspace}
          runId={run.id}
          step={step}
          excerpt={block.excerpt}
        />
      );
    case 'images':
      return (
        <WalkthroughProof
          workspace={workspace}
          run={run}
          step={step}
          items={block.screenshots}
          first={block.first}
        />
      );
    case 'files':
      return <FileList workspace={workspace} block={block} />;
    case 'checks':
      return <StepChecks block={block} pull={pull} />;
    case 'diagram':
      return (
        <WalkthroughDiagram
          workspace={workspace}
          run={run}
          step={step}
          title={title}
          diagram={block.diagram}
        />
      );
    case 'scenario':
      return (
        <WalkthroughScenario
          scenario={block.scenario}
          workspace={workspace}
          runId={run.id}
          step={step}
        />
      );
  }
}

export function StepBlocks({
  blocks,
  ...place
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  step: number;
  title: string;
  blocks: readonly StepBlock[];
  pull: WalkthroughPull;
}) {
  const [chosen, setChosen] = useState(0);
  const views = stepViews(blocks);
  const view = views[chosen];
  if (!view) return null;
  return (
    <Box gap={3}>
      {views.length > 1 ? (
        <Box className="flex-row flex-wrap" gap={1}>
          {views.map(({ label }, index) => (
            <Button
              key={label}
              label={label}
              variant={index === chosen ? 'tonal' : 'plain'}
              size="sm"
              onPress={() => setChosen(index)}
              accessibilityLabel={
                index === chosen ? `${label}, shown` : `Show ${label}`
              }
            />
          ))}
        </Box>
      ) : null}
      <StepBlockView {...place} block={view.block} />
    </Box>
  );
}

function TableRow({
  cells,
  muted,
  label,
}: {
  cells: readonly string[];
  muted: boolean;
  label?: string | undefined;
}) {
  return (
    <Box
      className="flex-row"
      accessible={label !== undefined}
      {...(label === undefined ? {} : { accessibilityLabel: label })}
    >
      {cells.map((cell, index) => (
        <Box key={index} className="flex-1 flex-row">
          {index > 0 ? <Separator orientation="vertical" /> : null}
          <Box className="min-w-0 flex-1" paddingX={2} paddingY={2}>
            <RichText
              text={cell}
              variant={muted ? 'secondary' : 'caption'}
              weight={muted ? 'normal' : 'medium'}
              tone={muted ? 'muted' : 'default'}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function ComparisonTable({
  comparison,
  actions,
}: {
  comparison: WalkthroughComparison;
  actions?: readonly ReactNode[] | undefined;
}) {
  return (
    <Card>
      <TableRow cells={comparison.columns} muted={false} />
      {comparison.rows.map((row, rowIndex) => (
        <Box key={rowIndex}>
          <Separator />
          <TableRow
            cells={row}
            muted
            label={row
              .map(
                (cell, index) => `${comparison.columns[index] ?? ''}: ${cell}.`,
              )
              .join(' ')}
          />
        </Box>
      ))}
      {actions ? (
        <Box>
          <Separator />
          <Box className="flex-row">
            {actions.map((action, index) => (
              <Box key={index} className="flex-1 flex-row">
                {index > 0 ? <Separator orientation="vertical" /> : null}
                <Box className="min-w-0 flex-1" padding={2} gap={1}>
                  {action}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      ) : null}
    </Card>
  );
}
