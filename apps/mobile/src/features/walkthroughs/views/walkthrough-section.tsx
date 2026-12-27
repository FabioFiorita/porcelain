import { Box } from '../../../components/ui/box';
import { Empty } from '../../../components/ui/empty';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { AsyncResult } from 'effect/reactivity';
import { WorkspaceGate, type Workspace } from '../../projects/index';
import { useWalkthrough } from '../queries/walkthrough';
import { WalkthroughPage } from './walkthrough-page';

export function WalkthroughSection() {
  return (
    <WorkspaceGate
      frame="pane"
      nested
      changed={<Empty title="Another worktree is selected now." />}
    >
      {(workspace) => (
        <WalkthroughReader key={workspace.key} workspace={workspace} />
      )}
    </WorkspaceGate>
  );
}

function WalkthroughReader({ workspace }: { workspace: Workspace }) {
  const { result, phase, refresh } = useWalkthrough(workspace);
  if (!phase)
    return AsyncResult.isFailure(result) ? (
      <Box padding={4}>
        <ErrorState
          message="The walkthrough could not be read."
          retry={{ label: 'Try again', onPress: refresh }}
        />
      </Box>
    ) : (
      <Spinner />
    );
  return <WalkthroughPage workspace={workspace} phase={phase} />;
}
