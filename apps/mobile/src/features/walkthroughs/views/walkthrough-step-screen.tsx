import { useRouter } from 'expo-router';
import { Empty } from '../../../components/ui/empty';
import { PageHeader } from '../../../components/ui/document-header';
import {
  useLayoutMove,
  useListDetailLayout,
} from '../../../components/ui/list-detail';
import { Box } from '../../../components/ui/box';
import { Screen } from '../../../components/ui/screen';
import type {
  WalkthroughContent,
  WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { WorkspaceGate, type Workspace } from '../../projects/index';
import { useReadyWalkthrough } from '../queries/walkthrough';
import { useWalkthroughReading } from '../store';
import { WalkthroughStep } from './walkthrough-step';

export function WalkthroughStepScreen({
  workspace,
  step,
}: {
  workspace: string | undefined;
  step: string | undefined;
}) {
  return (
    <Screen layout="fixed">
      <WorkspaceGate
        expectedWorkspace={workspace ?? ''}
        changed={<Empty title="Another worktree is selected now." />}
      >
        {(selected) => <StepReader workspace={selected} step={Number(step)} />}
      </WorkspaceGate>
    </Screen>
  );
}

function StepReader({
  workspace,
  step,
}: {
  workspace: Workspace;
  step: number;
}) {
  const router = useRouter();
  const ready = useReadyWalkthrough(workspace);
  if (!ready || !ready.content.stops[step - 1])
    return (
      <Empty
        title="The walkthrough changed since this step opened."
        action={{ label: 'Open walkthrough', onPress: () => router.back() }}
      />
    );
  return (
    <StepPage
      workspace={workspace}
      run={ready.run}
      content={ready.content}
      step={step}
    />
  );
}

function StepPage({
  workspace,
  run,
  content,
  step,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  content: WalkthroughContent;
  step: number;
}) {
  const router = useRouter();
  const total = content.stops.length;
  const { goTo, finish } = useWalkthroughReading(run.id, total);
  const layout = useListDetailLayout();
  useLayoutMove({
    place: 'pushed',
    mode: layout.measured,
    onMove: () => {
      goTo(step);
      router.back();
    },
  });
  const go = (next: number) => {
    goTo(next);
    router.setParams({ step: String(next) });
  };
  return (
    <Box className="flex-1" collapsable={false} onLayout={layout.onLayout}>
      <PageHeader
        title={`Step ${step} of ${total}`}
        actions={[
          {
            kind: 'button',
            id: 'previous-step',
            label: 'Previous step',
            icon: 'previous',
            disabled: step === 1,
            onPress: () => go(step - 1),
          },
          {
            kind: 'button',
            id: 'next-step',
            label: 'Next step',
            icon: 'next',
            disabled: step === total,
            onPress: () => go(step + 1),
          },
        ]}
      />
      <WalkthroughStep
        key={step}
        workspace={workspace}
        run={run}
        content={content}
        step={step}
        onNext={() => go(step + 1)}
        onDone={() => {
          finish();
          router.back();
        }}
      />
    </Box>
  );
}
