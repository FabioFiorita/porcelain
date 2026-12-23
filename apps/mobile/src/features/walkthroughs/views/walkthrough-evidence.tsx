import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type {
  WalkthroughPicture,
  WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import { Box } from '../../../components/ui/box';
import { ErrorState } from '../../../components/ui/error-state';
import { ImageTile } from '../../../components/ui/image-tile';
import { ImageView } from '../../../components/ui/image-view';
import { Spinner } from '../../../components/ui/spinner';
import { RichText } from '../../../components/ui/rich-text';
import type { Workspace } from '../../projects/index';
import { useWalkthroughAsset } from '../queries/walkthrough';

export function EvidenceImage({
  workspace,
  runId,
  item,
  label,
  tile = false,
}: {
  workspace: Workspace;
  runId: string;
  item: WalkthroughPicture;
  label: string;
  tile?: boolean;
}) {
  const asset = useWalkthroughAsset({
    workspace,
    runId,
    assetId: item.assetId,
  });
  const image = Option.getOrUndefined(AsyncResult.value(asset.result));
  if (image) return <ImageView data={image} label={label} quiet={tile} />;
  if (tile) return <Box className="flex-1" />;
  if (AsyncResult.isFailure(asset.result))
    return (
      <Box className="flex-1 justify-center" padding={4}>
        <ErrorState
          message="This screenshot could not be loaded."
          retry={{
            label: 'Read screenshot again',
            onPress: asset.refresh,
            pending: asset.result.waiting,
          }}
        />
      </Box>
    );
  return <Spinner />;
}

export function StepPictures({
  workspace,
  run,
  step,
  pictures,
}: {
  workspace: Workspace;
  run: WalkthroughRun;
  step: number;
  pictures: readonly WalkthroughPicture[];
}) {
  const router = useRouter();
  if (pictures.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="-mx-4"
      contentContainerClassName="gap-3 px-4"
    >
      {pictures.map((picture, index) => (
        <ImageTile
          key={index}
          accessibilityLabel={`Enlarge ${picture.label}`}
          image={
            <EvidenceImage
              workspace={workspace}
              runId={run.id}
              item={picture}
              label={`${picture.label} screenshot`}
              tile
            />
          }
          caption={
            <RichText
              text={`${picture.label} · ${picture.shows}`}
              variant="caption"
              tone="muted"
              lines={3}
            />
          }
          onPress={() =>
            router.push({
              pathname: '/walkthrough-screenshot',
              params: {
                workspace: workspace.key,
                run: run.id,
                step: String(step),
                index: String(index),
              },
            })
          }
        />
      ))}
    </ScrollView>
  );
}
