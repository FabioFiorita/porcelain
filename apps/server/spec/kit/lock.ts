import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { directoryLockIsHeld } from '../../src/runtime/directory-lock.ts';

export const lockIsHeld = (path: string): Promise<boolean> =>
  Effect.runPromise(
    directoryLockIsHeld(path).pipe(Effect.provide(NodeServices.layer)),
  );
