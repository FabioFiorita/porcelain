import { useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { commentsAt } from '@porcelain/client/comments/rules';
import {
  attentionLabel,
  failureCopy,
  foldedGrowth,
  growthSign,
  nextScreenLabel,
  plainText,
  readyUpdate,
  screenPlace,
  stepMarkdown,
  initialWriteFailure,
  stopPaths,
  walkthroughMeta,
  walkthroughModelLabel,
  type MetaFiles,
  walkthroughEvidenceNotice,
  acknowledgedWalkthroughPhase,
  type walkthroughPhase,
  walkthroughVerdict,
  type WalkthroughContent,
  type WalkthroughFailure,
  type WalkthroughRun,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import type { KeyboardScroller } from '../../../components/ui/keyboard-reveal';
import { IconButton } from '../../../components/ui/icon-button';
import { Progress } from '../../../components/ui/progress';
import { RichText } from '../../../components/ui/rich-text';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';
import { DraftComments, newCommentParams, useComments } from '../../comments';
import type { Workspace } from '../../projects/index';
import {
  ReviewScopes,
  reviewParams,
  useReviewScopes,
} from '../../workspace/index';
import { Empty } from '../../../components/ui/empty';
import { useOpenTab } from '../../../shared/application/open-tab';
import { useCopyText } from '../../../shared/application/copy';
import { useStartWalkthrough } from '../commands/start-walkthrough';
import {
  useConversations,
  type ConversationOwner,
} from '../queries/conversations';
import type { WalkthroughPull } from '@porcelain/client/walkthroughs';
import { useWalkthroughPull } from '../queries/pull';
import {
  useWalkthroughActivity,
  useWalkthroughScope,
} from '../queries/walkthrough';
import {
  useWalkthroughWriter,
  type WalkthroughWriter,
} from '../queries/writer';
import { useWalkthroughOffset, useWalkthroughScreen } from '../store';
import {
  EarlierComments,
  WalkthroughConversation,
} from './walkthrough-conversation';
import { WalkthroughStatus } from './walkthrough-status';
import { StepBlocks } from './walkthrough-blocks';
import { Briefing } from './walkthrough-briefing';
import { CallDecision } from './walkthrough-decision';
import { GuideOpening, StopNotes } from './walkthrough-guide';
import { WalkthroughMerge } from './walkthrough-merge';
import { WalkthroughStanding } from './walkthrough-standing';
import {
  WalkthroughWriterRow,
  walkthroughWriterUnavailable,
} from './walkthrough-writer';
import { useWritesBlocked } from '../../access';

type Phase = ReturnType<typeof walkthroughPhase>;

type UpdateFailure = {
  failure: WalkthroughFailure;
  writer: WalkthroughRun['writer'];
};

const GROWTH_TONES = {
  added: 'add',
  removed: 'del',
  changed: 'muted',
} as const;

function Column({
  place,
  children,
}: {
  place: string;
  children: (scroller: KeyboardScroller) => ReactNode;
}) {
  const { initial, remember } = useWalkthroughOffset(place);
  const [scroll, setScroll] = useState<ComponentRef<typeof ScrollView> | null>(
    null,
  );
  return (
    <Box className="flex-1" surface="background" collapsable={false}>
      <ScrollView
        ref={setScroll}
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentOffset={{ x: 0, y: initial }}
        scrollEventThrottle={100}
        onScroll={(event) => remember(event.nativeEvent.contentOffset.y)}
        contentContainerClassName="w-full max-w-3xl self-center gap-8 px-4 pt-5 pb-10"
      >
        {children(scroll)}
      </ScrollView>
    </Box>
  );
}

function Meta({
  run,
  content,
  writer,
  files,
}: {
  run: WalkthroughRun;
  content?: WalkthroughContent;
  writer?: WalkthroughWriter | undefined;
  files?: MetaFiles | null;
}) {
  const model = content
    ? walkthroughModelLabel(run, writer?.settings)
    : undefined;
  const notice = content ? undefined : walkthroughEvidenceNotice(run);
  return (
    <Text variant="mono" tone="muted">
      {walkthroughMeta(run, content, model, files)}
      {notice ? `\n${notice}` : ''}
    </Text>
  );
}

function Headline({ content }: { content: WalkthroughContent }) {
  return (
    <Text variant="largeTitle" weight="semibold" accessibilityRole="header">
      <Text variant="largeTitle" weight="semibold" tone="muted">
        {plainText(content.title).replace(/\.$/, '')}.
      </Text>{' '}
      {walkthroughVerdict(content)}
    </Text>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="secondary" weight="semibold" accessibilityRole="header">
      {children}
    </Text>
  );
}

function LinkButton({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <Button
      label={label}
      variant="plain"
      size="sm"
      align="start"
      className="-ml-3.5 self-start"
      onPress={onPress}
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
    />
  );
}

function Growth({ content }: { content: WalkthroughContent }) {
  const [open, setOpen] = useState(false);
  const { shown, hidden } = foldedGrowth(content, open);
  return (
    <Box gap={2}>
      <SectionTitle>How the system grew</SectionTitle>
      {shown.map((item, index) => (
        <Box key={`${index}:${item.what}`} className="flex-row" gap={2}>
          <Text
            variant="code"
            tone={GROWTH_TONES[item.change]}
            accessibilityLabel={item.change}
            className="w-3"
          >
            {growthSign(item)}
          </Text>
          <Box className="min-w-0 flex-1">
            <Text variant="secondary">
              <RichText text={item.what} variant="secondary" weight="medium" />
              <Text variant="secondary" weight="medium">
                .
              </Text>{' '}
              <RichText text={item.note} variant="secondary" tone="muted" />
            </Text>
          </Box>
        </Box>
      ))}
      {hidden > 0 ? (
        <LinkButton label={`${hidden} more`} onPress={() => setOpen(true)} />
      ) : null}
    </Box>
  );
}

function CallPanels({
  owner,
  stop,
  step,
}: {
  owner: ConversationOwner;
  stop: WalkthroughStop;
  step: number;
}) {
  return stop.callouts.map(({ attention, comparison }, index) => (
    <Card
      key={index}
      variant="warning"
      gap={2}
      padding={4}
      accessibilityLabel={`Your call: ${attentionLabel(attention)}`}
    >
      <Text variant="caption" weight="medium" tone="warn">
        Your call · {attentionLabel(attention)}
      </Text>
      <RichText text={attention.question} variant="headline" />
      <RichText text={attention.note} variant="secondary" tone="muted" />
      <CallDecision
        owner={owner}
        step={step}
        index={index}
        comparison={comparison}
      />
    </Card>
  ));
}

function StepDrafts({
  workspace,
  title,
}: {
  workspace: Workspace;
  title: string;
}) {
  const { view } = useComments(workspace);
  return (
    <DraftComments
      workspace={workspace}
      drafts={commentsAt(
        view,
        (anchor) => anchor.kind === 'step' && anchor.title === title,
      )}
    />
  );
}

function StepSection({
  owner,
  stop,
  step,
  total,
  pull,
  scroller,
}: {
  owner: ConversationOwner & { run: WalkthroughRun };
  stop: WalkthroughStop;
  step: number;
  total: number;
  pull: WalkthroughPull;
  scroller: KeyboardScroller;
}) {
  const router = useRouter();
  const { workspace, run } = owner;
  const title = plainText(stop.title);
  const { view } = useConversations(owner);
  const copy = useCopyText('step', 'The step could not be copied.');
  return (
    <Box gap={4}>
      <Box gap={2}>
        <RichText text={stop.title} variant="title" />
        <RichText text={stop.explanation} />
      </Box>
      <CallPanels owner={owner} stop={stop} step={step} />
      <StopNotes stop={stop} />
      <StepBlocks
        workspace={workspace}
        run={run}
        step={step}
        title={title}
        blocks={stop.blocks}
        pull={pull}
      />
      <StepDrafts workspace={workspace} title={title} />
      <WalkthroughConversation
        owner={owner}
        title={stop.title}
        stepTitle={title}
        scroller={scroller}
        actions={
          <>
            {stopPaths(stop).length > 0 ? (
              <Button
                label="See the code"
                variant="plain"
                size="sm"
                accessibilityLabel={`See the code for step ${step}`}
                onPress={() =>
                  router.push({
                    pathname: '/walkthrough-step',
                    params: { workspace: workspace.key, step: String(step) },
                  })
                }
              />
            ) : null}
            <Button
              label="Comment"
              variant="plain"
              size="sm"
              accessibilityLabel={`Comment on step ${step}`}
              onPress={() =>
                router.push({
                  pathname: '/comment',
                  params: newCommentParams(workspace.key, {
                    kind: 'step',
                    title,
                  }),
                })
              }
            />
            <Button
              label="Copy"
              variant="plain"
              size="sm"
              accessibilityLabel={`Copy step ${step} for an agent`}
              onPress={() =>
                copy.copy(
                  stepMarkdown({
                    run,
                    stop,
                    step,
                    total,
                    decisions: view?.decisions,
                  }),
                )
              }
            />
          </>
        }
      />
      {copy.failure ? (
        <Text variant="caption" tone="destructive" accessibilityRole="alert">
          {copy.failure}
        </Text>
      ) : null}
    </Box>
  );
}

function Written({
  workspace,
  run,
  content,
  freshness,
  progressRun,
  requesting,
  reused,
  updateFailure,
  onUpdate,
  writer,
  blocked,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  freshness: Parameters<typeof WalkthroughStatus>[0]['freshness'];
  progressRun: WalkthroughRun;
  requesting: boolean;
  reused: boolean;
  updateFailure: UpdateFailure | undefined;
  onUpdate: () => void;
  writer: WalkthroughWriter;
  blocked: boolean;
}) {
  const [screen, setScreen] = useWalkthroughScreen(run.id);
  const router = useRouter();
  const owner = { workspace, run };
  const pull = useWalkthroughPull(workspace, run);
  const activity = useWalkthroughActivity(workspace);
  const scope = useWalkthroughScope(workspace, content);
  const seeChange = () =>
    router.push({
      pathname: '/review-changes',
      params: {
        ...reviewParams(workspace.key, { kind: 'branch' }),
        walkthrough: 'true',
      },
    });
  const status = (
    <Box gap={3}>
      <WalkthroughStanding
        workspace={workspace}
        run={run}
        content={content}
        pull={pull}
      />
      <WalkthroughStatus
        run={progressRun}
        activity={activity}
        requesting={requesting}
        reused={reused}
        freshness={freshness}
        failure={updateFailure}
        onUpdate={onUpdate}
        writeBlock={writer.status?.block}
        updateDisabled={blocked}
        writerNotice={
          <WalkthroughWriterRow
            workspace={workspace}
            writer={writer}
            existingMessage={updateFailure?.failure.message}
            signedOut={updateFailure?.failure.kind === 'signed_out'}
          />
        }
      />
      <Meta run={run} content={content} writer={writer} files={scope.files} />
    </Box>
  );
  const headline = (
    <Box gap={3}>
      <Headline content={content} />
      <RichText text={content.summary} />
    </Box>
  );
  const stops = content.outcome === 'nothing' ? [] : content.stops;
  const total = stops.length;
  const wrapUp = (
    <>
      <Briefing
        workspace={workspace}
        owner={owner}
        run={run}
        content={content}
        pull={pull}
        jump={setScreen}
        scope={total === 0 ? undefined : scope}
        onUncovered={seeChange}
      />
      <EarlierComments owner={owner} titles={stops.map((stop) => stop.title)} />
      <Box gap={2}>
        <Separator />
        <LinkButton
          label={total === 0 ? 'See the change' : 'See every changed file'}
          onPress={seeChange}
        />
      </Box>
      <WalkthroughMerge
        workspace={workspace}
        run={run}
        content={content}
        pull={pull}
      />
    </>
  );
  if (total === 0)
    return (
      <Column place={workspace.key}>
        {() => (
          <>
            {headline}
            {status}
            {wrapUp}
          </>
        )}
      </Column>
    );
  const stop = stops[screen - 1];
  return (
    <Box className="flex-1" surface="background">
      <TourBar screen={screen} total={total} onScreen={setScreen} />
      <Column key={screen} place={`${run.id}:${screen}`}>
        {(scroller) => (
          <>
            {screen === 0 ? (
              <>
                {headline}
                <GuideOpening
                  workspace={workspace}
                  run={run}
                  content={content}
                  jump={setScreen}
                  start={
                    <Button
                      label={nextScreenLabel(0, stops)}
                      onPress={() => setScreen(1)}
                    />
                  }
                />
                {content.growth.length > 0 ? (
                  <Growth content={content} />
                ) : null}
                {status}
              </>
            ) : null}
            {stop ? (
              <>
                <StepSection
                  owner={owner}
                  stop={stop}
                  step={screen}
                  total={total}
                  pull={pull}
                  scroller={scroller}
                />
                <Button
                  label={nextScreenLabel(screen, stops)}
                  onPress={() => setScreen(screen + 1)}
                />
              </>
            ) : null}
            {screen > total ? wrapUp : null}
          </>
        )}
      </Column>
    </Box>
  );
}

function TourBar({
  screen,
  total,
  onScreen,
}: {
  screen: number;
  total: number;
  onScreen: (screen: number) => void;
}) {
  const place = screenPlace(screen, total);
  return (
    <Box
      className="w-full max-w-3xl flex-row items-center self-center"
      paddingX={4}
      paddingY={1}
      gap={3}
    >
      <Text variant="caption" tone="muted">
        {place}
      </Text>
      <Box className="flex-1">
        <Progress
          value={screen + 1}
          total={total + 2}
          label={place}
          accessibilityLabel="Walkthrough progress"
        />
      </Box>
      <Box className="flex-row">
        <IconButton
          icon="previous"
          size="sm"
          accessibilityLabel="Previous step"
          disabled={screen === 0}
          onPress={() => onScreen(screen - 1)}
        />
        <IconButton
          icon="chevron"
          size="sm"
          accessibilityLabel="Next step"
          disabled={screen > total}
          onPress={() => onScreen(screen + 1)}
        />
      </Box>
    </Box>
  );
}

function Unwritten({
  workspace,
  waiting,
  onWrite,
  writer,
  blocked,
}: {
  workspace: Workspace;
  waiting: boolean;
  onWrite: () => void;
  writer: WalkthroughWriter;
  blocked: boolean;
}) {
  const scopes = useReviewScopes(workspace);
  const openTab = useOpenTab();
  if (scopes.nothing)
    return (
      <Empty
        title="No changes to review."
        action={{ label: 'Files', onPress: () => openTab('files') }}
      />
    );
  const unavailable = walkthroughWriterUnavailable(writer);
  const write = unavailable ? null : (
    <Button
      label="Write walkthrough"
      size="sm"
      pending={waiting}
      disabled={!writer.status || blocked}
      onPress={onWrite}
    />
  );
  const choice = (
    <WalkthroughWriterRow workspace={workspace} writer={writer} primary inset />
  );
  return (
    <Column place={workspace.key}>
      {() => (
        <Box gap={6}>
          <Card variant="notice" padding={4} gap={2}>
            <Box gap={0.5}>
              <Text
                variant="headline"
                weight="semibold"
                accessibilityRole="header"
              >
                Changes to review
              </Text>
              {scopes.summary ? (
                <Text variant="caption" tone="muted">
                  {scopes.summary}
                </Text>
              ) : null}
            </Box>
            {unavailable || writer.failed ? (
              <Box gap={2} className="items-start">
                {choice}
                {write}
              </Box>
            ) : (
              <Box
                className="flex-row flex-wrap items-center justify-between"
                gap={2}
              >
                {choice}
                {write}
              </Box>
            )}
          </Card>
          <ReviewScopes workspace={workspace} scopes={scopes} />
        </Box>
      )}
    </Column>
  );
}

function Writing({
  workspace,
  run,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
}) {
  const activity = useWalkthroughActivity(workspace);
  return (
    <Column place={workspace.key}>
      {() => (
        <Box gap={3}>
          <Meta run={run} />
          <WalkthroughStatus run={run} activity={activity} />
        </Box>
      )}
    </Column>
  );
}

function Failed({
  workspace,
  run,
  failure,
  waiting,
  onRetry,
  writer,
  blocked,
}: {
  workspace: Workspace;
  run: WalkthroughRun | undefined;
  failure: WalkthroughFailure;
  waiting: boolean;
  onRetry: () => void;
  writer: WalkthroughWriter;
  blocked: boolean;
}) {
  const copy = failureCopy(failure, run);
  return (
    <Column place={workspace.key}>
      {() => (
        <Box gap={3} className="items-start">
          {run && <WalkthroughStatus run={run} requesting={waiting} />}
          <Text variant="title" accessibilityRole="header">
            {copy.title}
          </Text>
          {copy.message ? <Text tone="muted">{copy.message}</Text> : null}
          <WalkthroughWriterRow
            workspace={workspace}
            writer={writer}
            existingMessage={copy.message}
            signedOut={failure.kind === 'signed_out'}
            primary={walkthroughWriterUnavailable(writer)}
          />
          {walkthroughWriterUnavailable(writer) ? null : (
            <Button
              label="Try again"
              pending={waiting}
              disabled={blocked}
              onPress={onRetry}
            />
          )}
        </Box>
      )}
    </Column>
  );
}

export function WalkthroughPage({
  workspace,
  phase: observedPhase,
}: {
  workspace: Workspace;
  phase: Phase;
}) {
  const writer = useWalkthroughWriter(workspace);
  const blocked = useWritesBlocked(workspace.connection.environmentId);
  const write = useStartWalkthrough(
    workspace,
    observedPhase.kind !== 'unwritten' ? observedPhase.run : undefined,
    writer.next,
  );
  const phase = acknowledgedWalkthroughPhase(observedPhase, write.accepted);
  const startFailure = initialWriteFailure(phase, write.failure);
  if (startFailure)
    return (
      <Failed
        workspace={workspace}
        run={startFailure.run}
        failure={startFailure.failure}
        waiting={write.pending}
        onRetry={write.start}
        writer={writer}
        blocked={blocked}
      />
    );
  switch (phase.kind) {
    case 'unwritten':
      return (
        <Unwritten
          workspace={workspace}
          waiting={write.pending}
          onWrite={write.start}
          writer={writer}
          blocked={blocked}
        />
      );
    case 'writing':
      return <Writing workspace={workspace} run={phase.run} />;
    case 'failed':
      return (
        <Failed
          workspace={workspace}
          run={phase.run}
          failure={phase.failure}
          waiting={write.pending}
          onRetry={write.start}
          writer={writer}
          blocked={blocked}
        />
      );
    case 'ready': {
      const { failure } = readyUpdate(phase, write);
      return (
        <Written
          key={phase.run.id}
          workspace={workspace}
          run={phase.run}
          content={phase.content}
          freshness={phase.freshness}
          progressRun={phase.attempt ?? phase.run}
          requesting={write.pending}
          reused={
            write.accepted?.state.status === 'ready' &&
            write.accepted.id === phase.run.id
          }
          updateFailure={failure}
          onUpdate={write.start}
          writer={writer}
          blocked={blocked}
        />
      );
    }
  }
}
