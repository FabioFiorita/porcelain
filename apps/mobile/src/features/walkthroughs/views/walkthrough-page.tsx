import { useRouter } from 'expo-router';
import {
  acknowledgedWalkthroughPhase,
  failureCopy,
  initialWriteFailure,
  OLDER_VERSION_TEXT,
  readyUpdate,
  walkthroughEvidenceNotice,
  walkthroughMeta,
  walkthroughModelLabel,
  type walkthroughPhase,
  type WalkthroughFailure,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Empty } from '../../../components/ui/empty';
import { ListDetail } from '../../../components/ui/list-detail';
import { Separator } from '../../../components/ui/separator';
import { Text } from '../../../components/ui/text';
import { useOpenTab } from '../../../shared/application/open-tab';
import type { ListDetailMode } from '../../../shared/rules/list-detail';
import { useWritesBlocked } from '../../access';
import type { Workspace } from '../../projects/index';
import { ReviewScopes, useReviewScopes } from '../../workspace/index';
import { useStartWalkthrough } from '../commands/start-walkthrough';
import { useWalkthroughActivity } from '../queries/walkthrough';
import {
  useWalkthroughWriter,
  type WalkthroughWriter,
} from '../queries/writer';
import { useWalkthroughReading } from '../store';
import { Column } from './column';
import { WalkthroughOverview } from './walkthrough-overview';
import { WalkthroughStatus } from './walkthrough-status';
import { WalkthroughStep } from './walkthrough-step';
import {
  WalkthroughWriterRow,
  walkthroughWriterUnavailable,
} from './walkthrough-writer';

type Phase = ReturnType<typeof walkthroughPhase>;

type UpdateFailure = {
  failure: WalkthroughFailure;
  writer: WalkthroughRun['writer'];
};

function Meta({ run, model }: { run: WalkthroughRun; model?: string }) {
  const evidence = walkthroughEvidenceNotice(run);
  return (
    <Text variant="caption" tone="muted">
      {walkthroughMeta(run, model ?? run.writer.model)}
      {evidence ? `\n${evidence}` : ''}
    </Text>
  );
}

function Written({
  workspace,
  phase: { run, content, freshness, attempt },
  requesting,
  failure,
  onUpdate,
  writer,
  blocked,
}: {
  workspace: Workspace;
  phase: Extract<Phase, { kind: 'ready' }>;
  requesting: boolean;
  failure: UpdateFailure | undefined;
  onUpdate: () => void;
  writer: WalkthroughWriter;
  blocked: boolean;
}) {
  const router = useRouter();
  const activity = useWalkthroughActivity(workspace);
  const total = content.stops.length;
  const { reading, goTo, finish } = useWalkthroughReading(run.id, total);
  const status = (
    <WalkthroughStatus
      run={attempt ?? run}
      activity={activity}
      requesting={requesting}
      freshness={freshness}
      failure={failure}
      onUpdate={onUpdate}
      writeBlock={writer.status?.block}
      updateDisabled={blocked}
      writerNotice={
        <WalkthroughWriterRow
          workspace={workspace}
          writer={writer}
          existingMessage={failure?.failure.message}
          signedOut={failure?.failure.kind === 'signed_out'}
        />
      }
    />
  );
  const settled =
    freshness !== 'changed' && !failure && !requesting && !attempt;
  const overview = (mode: ListDetailMode) => (
    <WalkthroughOverview
      workspace={workspace}
      run={run}
      content={content}
      selected={mode === 'beside' ? reading.step : undefined}
      onStep={(step) => {
        goTo(step);
        if (mode === 'stack')
          router.push({
            pathname: '/walkthrough-step',
            params: { workspace: workspace.key, step: String(step) },
          });
      }}
      notice={settled ? null : status}
      about={
        <Box gap={2}>
          <Separator />
          <Meta run={run} model={walkthroughModelLabel(run, writer.settings)} />
          {settled ? status : null}
        </Box>
      }
    />
  );
  return (
    <ListDetail
      list={overview}
      detail={
        <WalkthroughStep
          key={reading.step}
          workspace={workspace}
          run={run}
          content={content}
          step={reading.step}
          onNext={() => goTo(reading.step + 1)}
          onDone={reading.read.includes(total) ? undefined : finish}
        />
      }
    />
  );
}

function Unwritten({
  workspace,
  waiting,
  olderVersion,
  onWrite,
  writer,
  blocked,
}: {
  workspace: Workspace;
  waiting: boolean;
  olderVersion: boolean;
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
            {olderVersion ? (
              <Text variant="secondary" tone="muted">
                {OLDER_VERSION_TEXT}
              </Text>
            ) : null}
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
          olderVersion={phase.olderVersion === true}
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
    case 'ready':
      return (
        <Written
          key={phase.run.id}
          workspace={workspace}
          phase={phase}
          requesting={write.pending}
          failure={readyUpdate(phase, write).failure}
          onUpdate={write.start}
          writer={writer}
          blocked={blocked}
        />
      );
  }
}
