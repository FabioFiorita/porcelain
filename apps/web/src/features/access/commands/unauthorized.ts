import { useAtomMount } from '@effect/atom-react';
import { Effect, FiberHandle } from 'effect';
import { browserAccess } from '@/shared/api/browser-access';
import { onUnauthorized } from '@/shared/api/unauthorized';
import {
  accessSession,
  applicationRuntime,
  environmentRuntime,
} from '../store';

const signOutOnceRefused = Effect.gen(function* () {
  const access = yield* browserAccess;
  if (access.kind === 'ended') yield* accessSession.clear();
});

const unauthorizedSubscription = environmentRuntime.atom(
  Effect.gen(function* () {
    const check = yield* FiberHandle.makeRuntime<never>();
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        onUnauthorized(() => {
          check(signOutOnceRefused, { onlyIfMissing: true });
        }),
      ),
      (unsubscribe) => Effect.sync(unsubscribe),
    );
  }),
);

function signOut() {
  applicationRuntime.runFork(accessSession.clear());
}

export function useSignOutWhenUnauthorized() {
  useAtomMount(unauthorizedSubscription);
  return signOut;
}

export function accessEnding() {
  return applicationRuntime.runPromise(
    browserAccess.pipe(
      Effect.map((access) =>
        access.kind === 'ended' ? access.reason : undefined,
      ),
    ),
  );
}
