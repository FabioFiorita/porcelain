import type { ReactNode } from 'react';
import {
  careLabel,
  changeMapColumns,
  choiceLabel,
  plainText,
  type ChangeMap,
  type WalkthroughContent,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Card, CardRows } from '../../../components/ui/card';
import { Item } from '../../../components/ui/item';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';
import { stepTarget, type Jump } from './walkthrough-briefing';
import { WalkthroughProof } from './walkthrough-evidence';

function ChangeMapList({ map, jump }: { map: ChangeMap; jump: Jump }) {
  return changeMapColumns(map).map((column) => (
    <Box key={column.title} gap={2}>
      <Text variant="caption" tone="muted" accessibilityRole="header">
        {column.title}
      </Text>
      <CardRows>
        {column.cards.map(({ id, kind, title, text, step }) => (
          <Item
            key={id}
            size="compact"
            title={plainText(title)}
            description={plainText(text)}
            trailing={
              step === undefined ? undefined : (
                <Text variant="caption" tone="muted">
                  Step {step}
                </Text>
              )
            }
            {...(step === undefined
              ? {}
              : { onPress: () => jump(stepTarget(step)) })}
          >
            {kind === 'worry' ? (
              <Text variant="caption" tone="warn">
                Worth a look
              </Text>
            ) : null}
          </Item>
        ))}
      </CardRows>
    </Box>
  ));
}

export function GuideOpening({
  workspace,
  run,
  content,
  jump,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  jump: Jump;
}) {
  const { headsUp = [], pictures = [], map } = content;
  return (
    <>
      {headsUp.length > 0 ? (
        <Card variant="warning" gap={2} padding={4}>
          <Text variant="caption" weight="medium" tone="warn">
            Before you spend time here
          </Text>
          {headsUp.map((note) => (
            <RichText key={note} text={note} variant="secondary" />
          ))}
        </Card>
      ) : null}
      {map ? (
        <Box gap={4}>
          <ChangeMapList map={map} jump={jump} />
        </Box>
      ) : null}
      {pictures.length > 0 ? (
        <WalkthroughProof
          workspace={workspace}
          run={run}
          step={0}
          first={0}
          items={pictures.map((picture) => ({
            ...picture,
            enlarge: `Enlarge ${picture.label}`,
          }))}
        />
      ) : null}
    </>
  );
}

export function Care({
  care,
}: {
  care: NonNullable<WalkthroughContent['care']>;
}) {
  return (
    <Text variant="secondary">
      <Text
        variant="secondary"
        weight="medium"
        tone={care.level === 'close' ? 'warn' : 'default'}
      >
        {careLabel(care)}.
      </Text>{' '}
      <RichText text={care.why} variant="secondary" tone="muted" />
    </Text>
  );
}

function StopNote({
  label,
  warn = false,
  children,
}: {
  label: string;
  warn?: boolean;
  children: ReactNode;
}) {
  return (
    <Box gap={1}>
      <Text variant="caption" weight="medium" tone={warn ? 'warn' : 'muted'}>
        {label}
      </Text>
      {children}
    </Box>
  );
}

export function StopNotes({ stop }: { stop: WalkthroughStop }) {
  const { choice, watch, untested } = stop;
  return (
    <>
      {choice ? (
        <StopNote
          label={choiceLabel(choice)}
          warn={choice.by === 'unconfirmed'}
        >
          <RichText text={choice.text} variant="secondary" />
          {choice.quote ? (
            <Text variant="secondary" tone="muted">
              “{choice.quote}”
            </Text>
          ) : null}
        </StopNote>
      ) : null}
      {watch ? (
        <StopNote label="Watch for">
          <RichText text={watch} variant="secondary" />
        </StopNote>
      ) : null}
      {untested ? (
        <StopNote label="Not tested" warn>
          <RichText text={untested} variant="secondary" />
        </StopNote>
      ) : null}
    </>
  );
}
