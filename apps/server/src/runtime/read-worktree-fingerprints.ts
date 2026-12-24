import type { ChangeStatusReader } from '@porcelain/changes/ports';
import { type Context, Effect } from 'effect';
import type { ReadChangeFingerprintsService } from '@porcelain/changes/services';

export const readWorktreeFingerprints = Effect.fn(
  'Changes.readWorktreeFingerprints',
)(function* (
  statusReader: ChangeStatusReader,
  fingerprintReader: Context.Service.Shape<
    typeof ReadChangeFingerprintsService
  >,
  worktreeId: string,
  purpose: 'listing' | 'review',
  paths?: readonly string[],
) {
  const status = yield* statusReader.readStatus({
    worktreeId,
    ...(paths === undefined ? {} : { paths }),
  });
  const { changes } = yield* fingerprintReader.execute({
    worktreeId,
    comparisons: status.changes,
    paths,
    listing: purpose === 'listing',
  });
  return { status, changes };
});
