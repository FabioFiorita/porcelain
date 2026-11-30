import type { Effect } from 'effect';
import type { PlatformError } from 'effect/PlatformError';

export type DirectoryLock = {
  readonly release: Effect.Effect<void>;
  readonly witness: string | undefined;
  readonly recordWitness: (
    witness: string,
  ) => Effect.Effect<void, PlatformError>;
};
