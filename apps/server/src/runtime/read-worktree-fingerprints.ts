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
) {
  const status = yield* statusReader.readStatus({ worktreeId });
  const { changes } = yield* fingerprintReader.execute({
    worktreeId,
    comparisons: status.changes,
    paths: undefined,
    listing: purpose === 'listing',
  });
  return { status, changes };
});
