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
import { CardRows } from '../../../components/ui/card';
import { Item } from '../../../components/ui/item';
import { Text } from '../../../components/ui/text';
import type { Workspace } from '../../projects/index';
import type { Jump } from './walkthrough-briefing';
import { WalkthroughProof } from './walkthrough-evidence';
import { Folds, type FoldedNote } from './walkthrough-folds';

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
            {...(step === undefined ? { description: plainText(text) } : {})}
            accessibilityLabel={`${plainText(title)}. ${plainText(text)}`}
            trailing={
              step === undefined ? undefined : (
                <Text variant="caption" tone="muted">
                  Step {step}
                </Text>
              )
            }
            {...(step === undefined ? {} : { onPress: () => jump(step) })}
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

function openingNotes({
  headsUp = [],
  care,
  story,
}: WalkthroughContent): readonly FoldedNote[] {
  return [
    ...headsUp.map(({ title, text }) => ({ label: plainText(title), text })),
    ...(care ? [{ label: careLabel(care), text: care.why }] : []),
    ...(story ? [{ label: 'The whole story', text: story }] : []),
  ];
}

export function GuideOpening({
  workspace,
  run,
  content,
  start,
  jump,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  start: ReactNode;
  jump: Jump;
}) {
  const { pictures = [], map } = content;
  return (
    <>
      <Folds notes={openingNotes(content)} />
      {start}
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

export function StopNotes({ stop }: { stop: WalkthroughStop }) {
  const { detail, choice, watch, untested } = stop;
  return (
    <Folds
      notes={[
        ...(detail ? [{ label: 'How it works', text: detail }] : []),
        ...(choice
          ? [
              {
                label: choiceLabel(choice),
                text: choice.text,
                quote: choice.quote,
              },
            ]
          : []),
        ...(watch ? [{ label: 'Watch for', text: watch }] : []),
        ...(untested ? [{ label: 'Not tested', text: untested }] : []),
      ]}
    />
  );
}
