import type { DiffContent } from '@porcelain/client/changes/rules';
import { isImagePath } from '@porcelain/client/files/rules';

export type ImageVersion = {
  label: string;
  path: string;
  objectId: string;
};

export function imageVersions(
  file: { oldPath?: string | undefined; newPath?: string | undefined },
  content: DiffContent | undefined,
): ImageVersion[] {
  if (content?.kind !== 'binary') return [];
  const { oldPath, newPath } = file;
  const { oldObjectId, newObjectId } = content;
  return [
    ...(oldPath && oldObjectId
      ? [{ label: 'Before', path: oldPath, objectId: oldObjectId }]
      : []),
    ...(newPath && newObjectId
      ? [{ label: 'After', path: newPath, objectId: newObjectId }]
      : []),
  ].filter((version) => isImagePath(version.path));
}
