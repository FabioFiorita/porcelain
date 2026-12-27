import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Effect } from 'effect';
import type { WalkthroughWriterChoice } from '@porcelain/walkthroughs/models';
import type { WalkthroughModelReader } from '@porcelain/walkthroughs/ports';
import {
  unsupportedWalkthroughEffortMessage,
  walkthroughWriterAvailability,
} from '@porcelain/walkthroughs/rules';
import type { ReadProfiles } from '../shared/commands/provider-profile.ts';
import { failure, unavailableWriter } from './provider-failure.ts';

export const temporaryFolder = Effect.acquireRelease(
  Effect.tryPromise(() => mkdtemp(join(tmpdir(), 'porcelain-walkthrough-'))),
  (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
);

export function writerProfileReader(
  models: WalkthroughModelReader,
  readProfiles: ReadProfiles | undefined,
) {
  return Effect.fn('WriterSetup.profile')(function* (
    writer: WalkthroughWriterChoice,
  ) {
    const availability = walkthroughWriterAvailability(
      writer,
      yield* models.read(writer.profile),
    );
    if (availability.kind === 'missing-model')
      return yield* unavailableWriter(writer);
    if (availability.kind === 'unsupported-effort')
      return yield* failure(
        'other',
        `${unsupportedWalkthroughEffortMessage(availability.model.label, writer.effort)} Choose a supported effort in walkthrough settings.`,
      );
    if (!writer.profile) return undefined;
    const profile = (yield* readProfiles?.() ?? Effect.succeed([])).find(
      (entry) =>
        entry.id === writer.profile && entry.provider === writer.provider,
    );
    if (!profile) return yield* unavailableWriter(writer);
    return profile;
  });
}
