import { useState } from 'react';
import {
  stepScreenshots,
  type WalkthroughContent,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { Empty } from '../../../components/ui/empty';
import { IconButton } from '../../../components/ui/icon-button';
import { RichText } from '../../../components/ui/rich-text';
import { Sheet } from '../../../components/ui/sheet';
import { Text } from '../../../components/ui/text';
import { WorkspaceGate, type Workspace } from '../../projects/index';
import { useReadyWalkthrough } from '../queries/walkthrough';
import { EvidenceImage } from './walkthrough-evidence';

function screenshotsAt(content: WalkthroughContent, step: number) {
  if (step === 0) return content.pictures ?? [];
  const stop = content.stops[step - 1];
  return stop ? stepScreenshots(stop) : [];
}

const unavailable = (
  <Empty title="The walkthrough changed since this screenshot opened." />
);

export function WalkthroughScreenshotSheet({
  workspace,
  run,
  step,
  index,
}: {
  workspace: string | undefined;
  run: string | undefined;
  step: string | undefined;
  index: string | undefined;
}) {
  return (
    <Sheet title="Screenshot" layout="fixed">
      <WorkspaceGate
        frame="pane"
        expectedWorkspace={workspace ?? ''}
        changed={unavailable}
      >
        {(selected) => (
          <ScreenshotReader
            workspace={selected}
            run={run}
            step={Number(step)}
            initial={Number(index)}
          />
        )}
      </WorkspaceGate>
    </Sheet>
  );
}

function ScreenshotReader({
  workspace,
  run,
  step,
  initial,
}: {
  workspace: Workspace;
  run: string | undefined;
  step: number;
  initial: number;
}) {
  const ready = useReadyWalkthrough(workspace);
  const [shown, setShown] = useState(Number.isInteger(initial) ? initial : 0);
  const items =
    ready && ready.run.id === run ? screenshotsAt(ready.content, step) : [];
  const item = items[shown];
  if (!ready || !item) return unavailable;
  return (
    <Box className="flex-1" paddingX={4} paddingBottom={8} gap={3}>
      <Box className="flex-row items-center" gap={2}>
        <Box className="min-w-0 flex-1">
          <RichText
            text={`${item.label} · ${item.shows}`}
            variant="secondary"
          />
        </Box>
        {items.length > 1 ? (
          <Box className="flex-row items-center" gap={1}>
            <IconButton
              icon="previous"
              size="sm"
              accessibilityLabel="Previous screenshot"
              disabled={shown === 0}
              onPress={() => setShown(shown - 1)}
            />
            <Text variant="caption" tone="muted">
              {shown + 1} of {items.length}
            </Text>
            <IconButton
              icon="chevron"
              size="sm"
              accessibilityLabel="Next screenshot"
              disabled={shown === items.length - 1}
              onPress={() => setShown(shown + 1)}
            />
          </Box>
        ) : null}
      </Box>
      <Box className="flex-1" surface="panel">
        <EvidenceImage
          key={item.assetId}
          workspace={workspace}
          runId={ready.run.id}
          item={item}
          label={`${item.label} screenshot`}
        />
      </Box>
    </Box>
  );
}
