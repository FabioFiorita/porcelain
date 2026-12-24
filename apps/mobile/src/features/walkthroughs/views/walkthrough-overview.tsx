import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  callDecision,
  attentionLabel,
  callState,
  plainText,
  stepFilesLabel,
  stopPaths,
  type WalkthroughContent,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { DisclosureHeader } from '../../../components/ui/disclosure-header';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { RichText } from '../../../components/ui/rich-text';
import { Text } from '../../../components/ui/text';
import { CommentsSummary } from '../../comments';
import type { Workspace } from '../../projects/index';
import { reviewParams } from '../../workspace/index';
import { useMarkFiles } from '../commands/review';
import { useConversations } from '../queries/conversations';
import { useWalkthroughPull } from '../queries/pull';
import { useGuideReview, type GuideReview } from '../queries/review';
import { useWalkthroughReading } from '../store';
import { useChangedFileOpening } from './changed-file-opening';
import { Column } from './column';
import { FileRows } from './step-files';
import { EarlierComments } from './walkthrough-conversation';
import { WalkthroughMerge } from './walkthrough-merge';
import { WalkthroughStanding } from './walkthrough-standing';

const CALL_TEXT = {
  open: 'Your call',
  'needs-commit': 'Needs a commit',
  decided: 'Decided',
} as const;

type OverviewProps = {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  selected?: number | undefined;
  onStep: (step: number) => void;
};

function StepRow({
  stop,
  step,
  done,
  selected,
  recorded,
  onPress,
}: {
  stop: WalkthroughStop;
  step: number;
  done: boolean;
  selected: boolean;
  recorded: Parameters<typeof callState>[1];
  onPress: () => void;
}) {
  const { attention } = stop;
  const call = attention?.decision && callState(attention.decision, recorded);
  const flag =
    attention && (call ? CALL_TEXT[call] : attentionLabel(attention));
  const files = stepFilesLabel(stopPaths(stop).length);
  const title = plainText(stop.title);
  return (
    <Item
      size="compact"
      title={title}
      titleNumberOfLines={3}
      selected={selected}
      selectionTone="neutral"
      accessibilityLabel={[
        `Step ${step}: ${title}`,
        done ? 'reviewed' : undefined,
        flag,
        files,
      ]
        .filter(Boolean)
        .join(', ')}
      leading={
        <Box className="w-5 items-center">
          {done ? (
            <Icon name="reviewed" tone="add" />
          ) : (
            <Text variant="secondary" tone="muted">
              {step}
            </Text>
          )}
        </Box>
      }
      onPress={onPress}
    >
      <Text variant="caption" tone="muted">
        {flag ? (
          <Text
            variant="caption"
            weight="medium"
            tone={call === 'decided' ? 'muted' : 'warn'}
          >
            {flag}
          </Text>
        ) : null}
        {flag ? ' · ' : ''}
        {files}
      </Text>
    </Item>
  );
}

function ReviewedCount({ done, total }: GuideReview['progress']) {
  if (total === 0) return null;
  return (
    <Box gap={2}>
      <Text variant="caption" tone="muted">
        {done} of {total} {total === 1 ? 'file' : 'files'} reviewed
      </Text>
      <Box
        className="h-1 overflow-hidden rounded-full bg-muted"
        accessible={false}
      >
        <View
          className="h-full rounded-full bg-add-fg"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </Box>
    </Box>
  );
}

function OutsideFiles({
  workspace,
  review,
}: {
  workspace: Workspace;
  review: GuideReview;
}) {
  const [open, setOpen] = useState(false);
  const marking = useMarkFiles(workspace, review.range);
  const opening = useChangedFileOpening(workspace);
  const { outside } = review;
  if (outside.length === 0) return null;
  const title = `${outside.length === 1 ? '1 changed file' : `${outside.length} changed files`} outside these steps`;
  return (
    <Box gap={2}>
      <Card>
        <DisclosureHeader
          title={title}
          expanded={open}
          accessibilityLabel={title}
          onToggle={() => setOpen(!open)}
        />
      </Card>
      {open ? (
        <>
          <FileRows
            paths={outside}
            opening={opening}
            review={review}
            marking={marking}
          />
          {opening.failure}
          {marking.failure ? (
            <Text
              variant="caption"
              tone="destructive"
              accessibilityRole="alert"
            >
              {marking.failure}
            </Text>
          ) : null}
        </>
      ) : null}
    </Box>
  );
}

export function WalkthroughOverview({
  workspace,
  run,
  content,
  selected,
  onStep,
  notice,
  about,
}: OverviewProps & { notice: ReactNode; about: ReactNode }) {
  const router = useRouter();
  const { stops, facts } = content;
  const { reading } = useWalkthroughReading(run.id, stops.length);
  const review = useGuideReview(workspace, content);
  const pull = useWalkthroughPull(workspace, run);
  const owner = { workspace, run };
  const { view } = useConversations(owner);
  const done = stops.map((_, index) => review.isDone(index + 1, reading.read));
  const next = done.indexOf(false) + 1;
  return (
    <Column place={`${workspace.key}:${run.id}`}>
      {() => (
        <>
          <Box gap={2}>
            <RichText text={content.title.replace(/\.$/, '')} variant="title" />
            <RichText text={content.summary} />
            {facts.map(({ title, text }) => (
              <Text key={title} variant="secondary" tone="muted">
                <RichText text={title} variant="secondary" weight="medium" />{' '}
                <RichText text={text} variant="secondary" tone="muted" />
              </Text>
            ))}
          </Box>
          {notice}
          <WalkthroughStanding
            workspace={workspace}
            run={run}
            content={content}
            pull={pull}
          />
          <Box gap={3}>
            <ReviewedCount {...review.progress} />
            <Box className="-mx-4">
              {stops.map((stop, index) => (
                <StepRow
                  key={index}
                  stop={stop}
                  step={index + 1}
                  done={done[index] === true}
                  selected={selected === index + 1}
                  recorded={callDecision(view?.decisions, index + 1)}
                  onPress={() => onStep(index + 1)}
                />
              ))}
            </Box>
            {selected === undefined && next > 0 ? (
              <Button
                label={
                  done.includes(true) ? `Continue with step ${next}` : 'Start'
                }
                onPress={() => onStep(next)}
              />
            ) : null}
          </Box>
          <OutsideFiles workspace={workspace} review={review} />
          <Button
            label="See every changed file"
            variant="plain"
            size="sm"
            align="start"
            className="-ml-3.5 self-start"
            onPress={() =>
              router.push({
                pathname: '/review-changes',
                params: {
                  ...reviewParams(workspace.key, { kind: 'branch' }),
                  walkthrough: 'true',
                },
              })
            }
          />
          <CommentsSummary workspace={workspace} />
          <EarlierComments
            owner={owner}
            titles={stops.map((stop) => stop.title)}
          />
          <WalkthroughMerge
            workspace={workspace}
            run={run}
            content={content}
            pull={pull}
          />
          {about}
        </>
      )}
    </Column>
  );
}
