import { StateFailure, StateSpinner } from '@/shared/views/state-notice';
import { Cause, Option } from 'effect';
import { fileErrorMessage } from '@porcelain/client/files/rules';
import { AsyncResult } from 'effect/reactivity';
import { assetUrl } from '@/features/files/rules/html-assets';
import type { FilesScope } from '@porcelain/client/files/rules';
import { useAsset } from '@/features/files/queries/preview-assets';
import { type Connection } from '@/shared/workspace/connection';

type ImageVersion = {
  label: string;
  path: string;
  objectId?: string | undefined;
};

export function ImageVersions({
  versions,
  scope,
  connection,
}: {
  versions: readonly ImageVersion[];
  scope: FilesScope;
  connection: Connection;
}) {
  if (versions.length === 0) return null;
  return (
    <div className="mt-1 flex w-full flex-wrap gap-2">
      {versions.map((version) => (
        <figure
          key={version.label}
          className="min-w-48 flex-1 rounded-md border bg-background"
        >
          <figcaption className="px-3 pt-2 font-sans text-muted-foreground">
            {version.label}
          </figcaption>
          <ImagePreview
            scope={scope}
            connection={connection}
            path={version.path}
            objectId={version.objectId}
            label={`${version.label}: ${version.path}`}
          />
        </figure>
      ))}
    </div>
  );
}

export function ImagePreview({
  scope,
  path,
  connection,
  objectId,
  label = path,
}: {
  scope: FilesScope;
  path: string;
  connection: Connection;
  objectId?: string | undefined;
  label?: string;
}) {
  const query = useAsset(connection, scope, path, objectId);
  return (
    <div className="flex w-full flex-col items-center gap-2 p-4">
      <ImageAsset query={query} label={label} />
    </div>
  );
}

function ImageAsset({
  query,
  label,
}: {
  query: ReturnType<typeof useAsset>;
  label: string;
}) {
  const { result, retry } = query;
  if (AsyncResult.isInitial(result))
    return <StateSpinner label="Reading the image" />;
  if (AsyncResult.isFailure(result))
    return (
      <StateFailure
        description={fileErrorMessage(Cause.squash(result.cause))}
        onRetry={retry}
      />
    );
  return (
    <img
      src={assetUrl(Option.getOrThrow(AsyncResult.value(result)))}
      alt={label}
      className="max-h-[70vh] max-w-full object-contain"
    />
  );
}
