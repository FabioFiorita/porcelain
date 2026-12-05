import { Fragment, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Badge } from '../../../components/ui/badge';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { CommitRow } from '../../../components/ui/commit-row';
import { Empty } from '../../../components/ui/empty';
import { ErrorState } from '../../../components/ui/error-state';
import { Field } from '../../../components/ui/field';
import { GroupHeader } from '../../../components/ui/group-header';
import { Input } from '../../../components/ui/input';
import { Item } from '../../../components/ui/item';
import { Message } from '../../../components/ui/message';
import { Separator } from '../../../components/ui/separator';
import { Spinner } from '../../../components/ui/spinner';
import { StatusTile } from '../../../components/ui/status-tile';
import { StepRow } from '../../../components/ui/step-row';
import { Text } from '../../../components/ui/text';
import {
  deepPath,
  failureMessage,
  longBranch,
  longFileName,
  messyCommits,
  offlineMessage,
  scenarioLabels,
  scenarios,
  typicalCommits,
  type Scenario,
} from './messy-data';

export function ScenarioBar({
  scenario,
  narrow,
  onScenario,
  onNarrow,
}: {
  scenario: Scenario;
  narrow: boolean;
  onScenario: (scenario: Scenario) => void;
  onNarrow: (narrow: boolean) => void;
}) {
  return (
    <Box gap={2}>
      <Box className="flex-row flex-wrap" gap={2}>
        {scenarios.map((option) => (
          <Badge
            key={option}
            label={scenarioLabels[option]}
            variant={option === scenario ? 'brand' : 'outline'}
            accessibilityState={{ selected: option === scenario }}
            onPress={() => onScenario(option)}
          />
        ))}
      </Box>
      <Badge
        label={narrow ? 'Narrow: 320pt' : 'Width: full'}
        variant={narrow ? 'brand' : 'outline'}
        accessibilityLabel="Narrow width"
        accessibilityState={{ checked: narrow }}
        onPress={() => onNarrow(!narrow)}
      />
    </Box>
  );
}

export function MatrixFrame({
  narrow,
  children,
}: {
  narrow: boolean;
  children: ReactNode;
}) {
  return narrow ? (
    <Box className="w-80 flex-1 self-center border-x border-dashed border-border">
      {children}
    </Box>
  ) : (
    <Box className="flex-1">{children}</Box>
  );
}

export function StatesMatrix({
  scenario,
  narrow,
  onScenario,
  onNarrow,
}: {
  scenario: Scenario;
  narrow: boolean;
  onScenario: (scenario: Scenario) => void;
  onNarrow: (narrow: boolean) => void;
}) {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Box gap={6} paddingX={6} paddingY={8}>
        <Text variant="title">States</Text>
        <ScenarioBar
          scenario={scenario}
          narrow={narrow}
          onScenario={onScenario}
          onNarrow={onNarrow}
        />
        <MatrixFrame narrow={narrow}>
          <Box gap={6}>
            {sections.map(([title, render]) => (
              <Box key={title} gap={2}>
                <GroupHeader label={title} variant="section" />
                {render(scenario)}
              </Box>
            ))}
          </Box>
        </MatrixFrame>
      </Box>
    </ScrollView>
  );
}

const noop = () => undefined;

function itemTitles(scenario: Scenario) {
  if (scenario === 'many')
    return Array.from({ length: 40 }, (_, index) => `file-${index + 1}.ts`);
  if (scenario === 'messy')
    return [longFileName, '設定ファイル-日本語のドキュメント.md'];
  return ['button.tsx', 'input.tsx'];
}

const headerCounts: Record<Scenario, number> = {
  typical: 3,
  messy: 3,
  many: 12408,
  pending: 3,
  empty: 0,
  failed: 3,
  offline: 3,
};

const fieldErrors: Record<Scenario, string | undefined> = {
  typical: undefined,
  messy: undefined,
  many: undefined,
  pending: undefined,
  empty: undefined,
  failed: failureMessage,
  offline: offlineMessage,
};

const typicalValue = 'Keep native navigation';

const fieldValues: Record<Scenario, string> = {
  typical: typicalValue,
  messy: `Merge ${longBranch} into main and regenerate ${longFileName}`,
  many: typicalValue,
  pending: typicalValue,
  empty: '',
  failed: typicalValue,
  offline: typicalValue,
};

function notice(scenario: Scenario) {
  if (scenario === 'pending') return <Spinner />;
  if (scenario === 'failed')
    return (
      <ErrorState
        message={failureMessage}
        retry={{ label: 'Try again', onPress: noop }}
      />
    );
  if (scenario === 'offline')
    return (
      <ErrorState
        message={offlineMessage}
        retry={{ label: 'Try again', onPress: noop, pending: true }}
      />
    );
  return undefined;
}

const sections: readonly (readonly [
  string,
  (scenario: Scenario) => ReactNode,
])[] = [
  [
    'Item',
    (scenario) =>
      notice(scenario) ??
      (scenario === 'empty' ? (
        <Empty title="No changed files" />
      ) : (
        <Card>
          {itemTitles(scenario).map((title, index) => (
            <Fragment key={title}>
              {index > 0 ? <Separator inset="leading" /> : null}
              <Item
                title={title}
                description={
                  scenario === 'messy' ? deepPath : 'src/components/ui'
                }
                detail={scenario === 'messy' ? '+1204 −3388' : '+3 −1'}
                titleNumberOfLines={1}
                descriptionNumberOfLines={1}
                leading={<StatusTile name="file" tone="muted" />}
                trailing={<Badge label="Modified" variant="secondary" />}
                onPress={noop}
              />
            </Fragment>
          ))}
          <Separator inset="leading" />
          <Item
            title={scenario === 'messy' ? longBranch : 'main'}
            description="Pending action"
            leading={<StatusTile name="branch" tone="brand" />}
            pending
            onPress={noop}
          />
        </Card>
      )),
  ],
  [
    'CommitRow',
    (scenario) =>
      notice(scenario) ??
      (scenario === 'empty' ? (
        <Empty title="No commits yet" />
      ) : (
        <Box>
          {(scenario === 'messy' ? messyCommits : typicalCommits).map(
            (entry, index, all) => (
              <CommitRow
                key={entry.id}
                entry={entry}
                connected={index > 0}
                last={index === all.length - 1}
                onPress={noop}
              />
            ),
          )}
        </Box>
      )),
  ],
  [
    'StepRow',
    (scenario) =>
      notice(scenario) ??
      (scenario === 'empty' ? (
        <Empty title="No steps yet" />
      ) : (
        <Card padding={2}>
          <StepRow number={1} name="Read the changes" state="passed" />
          <StepRow
            number={2}
            name={
              scenario === 'messy'
                ? `Reading ${deepPath} and its callers across the workspace`
                : 'Reading src/button.tsx'
            }
            state="running"
            detail={scenario === 'messy' ? '18 min 42 s elapsed' : '12 s'}
          />
          <StepRow
            number={3}
            name="Place the evidence"
            state="failed"
            detail="Failed"
          />
          <StepRow number={4} name="Summarize" state="pending" />
        </Card>
      )),
  ],
  [
    'GroupHeader and Badge',
    (scenario) =>
      notice(scenario) ?? (
        <Box gap={2}>
          <GroupHeader
            label={
              scenario === 'messy'
                ? 'Changes in packages/server/src/features/payments/adapters'
                : 'Changes'
            }
            count={headerCounts[scenario]}
            action={
              <Button
                label="Mark all"
                size="sm"
                variant="plain"
                onPress={noop}
              />
            }
          />
          <Box className="flex-row flex-wrap" gap={1}>
            <Badge
              label={scenario === 'messy' ? longBranch : 'main'}
              labelNumberOfLines={1}
              className="max-w-full"
              variant="secondary"
            />
            <Badge label="Open" variant="open" />
            <Badge label="Draft" variant="draft" />
          </Box>
        </Box>
      ),
  ],
  [
    'Field and Input',
    (scenario) => (
      <Field
        label={
          scenario === 'messy'
            ? 'Commit message for the reconciliation scheduler change'
            : 'Commit message'
        }
        description="Summarize the change in one line."
        error={fieldErrors[scenario]}
      >
        <Input
          accessibilityLabel="Commit message"
          placeholder="Describe the change"
          value={fieldValues[scenario]}
          invalid={scenario === 'failed' || scenario === 'offline'}
          disabled={scenario === 'pending' || scenario === 'offline'}
        />
      </Field>
    ),
  ],
  [
    'Message',
    (scenario) =>
      notice(scenario) ??
      (scenario === 'empty' ? (
        <Empty title="Ask about the Walkthrough" />
      ) : (
        <Box gap={3}>
          <Message align="end">
            <Text>
              {scenario === 'messy'
                ? `Why does ${deepPath} retry three times?`
                : 'Why retry?'}
            </Text>
          </Message>
          <Message author="Porcelain">
            <Text>
              {scenario === 'messy'
                ? `The adapter in ${deepPath} wraps the webhook call in an idempotent retry so a dropped connection from ${longBranch} never double-books a payment.`
                : 'A dropped connection would double-book a payment.'}
            </Text>
          </Message>
        </Box>
      )),
  ],
];
