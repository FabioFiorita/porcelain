import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import {
  fileErrorMessage,
  type FilesScope,
} from '@porcelain/client/files/rules';
import { StateNotice, StateSpinner } from '@/shared/views/state-notice';
import { type Connection } from '@/shared/workspace/connection';
import { usePreviewAsset } from '../queries/preview-assets';
import { assetUrl } from '../rules/html-assets';

export function MediaPreview({
  scope,
  path,
  kind,
  connection,
}: {
  scope: FilesScope;
  path: string;
  kind: 'video' | 'audio';
  connection: Connection;
}) {
  const result = usePreviewAsset(connection, scope, path, path);
  if (result === undefined || AsyncResult.isInitial(result))
    return <StateSpinner label={`Reading the ${kind}`} />;
  const asset = Option.getOrNull(AsyncResult.value(result));
  if (asset === null)
    return (
      <StateNotice
        message={
          AsyncResult.isFailure(result)
            ? fileErrorMessage(Cause.squash(result.cause))
            : `This ${kind} is too large to play here, or it is no longer in the project.`
        }
      />
    );
  const Player = kind;
  return (
    <div className="flex w-full flex-col items-center p-4">
      <Player
        src={assetUrl(asset)}
        controls
        preload="metadata"
        aria-label={path}
        className={
          kind === 'video'
            ? 'max-h-[70vh] max-w-full rounded-lg border bg-black'
            : 'w-full max-w-120'
        }
      />
    </div>
  );
}
