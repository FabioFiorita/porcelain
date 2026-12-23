import { useAtom, useAtomMount, useAtomValue } from '@effect/atom-react';
import { Effect } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import {
  appUpdateDownloaded,
  appUpdatesEnabled,
  downloadAppUpdate,
  onAppUpdateChange,
  reloadApp,
} from '../../../shared/adapters/app-updates';
import { statusActivity } from '../../../shared/adapters/status-activity';
import { shouldLookForUpdate } from '../rules/app-update';

const launchedAt = Date.now();

const updateDownloaded = Atom.make((get) => {
  get.addFinalizer(
    onAppUpdateChange(() => get.setSelf(appUpdateDownloaded())),
  );
  return appUpdateDownloaded();
});

const lastLook = Atom.make<number | undefined>(undefined).pipe(Atom.keepAlive);

const checkForUpdate = Atom.fn((asked: 'by-person' | 'quietly', get) => {
  get.set(lastLook, Date.now());
  const look = Effect.tryPromise(() => downloadAppUpdate());
  return asked === 'by-person'
    ? Effect.as(look, asked)
    : Effect.as(Effect.ignore(look), asked);
}).pipe(Atom.keepAlive);

const lookWhenShown = Atom.make((get) => {
  if (appUpdatesEnabled && shouldLookForUpdate(get.once(lastLook), Date.now()))
    get.set(checkForUpdate, 'quietly');
}).pipe(Atom.setIdleTTL(0));

export const lookOnReturn = Atom.make((get) => {
  if (!appUpdatesEnabled) return;
  get.addFinalizer(
    statusActivity.subscribe(() => {
      if (
        statusActivity.isActive() &&
        shouldLookForUpdate(get.once(lastLook) ?? launchedAt, Date.now())
      )
        get.set(checkForUpdate, 'quietly');
    }),
  );
});

export const restartingApp = Atom.make(false).pipe(Atom.keepAlive);

const restartApp = Atom.fn((_: void, get) =>
  Effect.tryPromise(() => {
    get.set(restartingApp, true);
    return reloadApp();
  }).pipe(
    Effect.tapError(() => Effect.sync(() => get.set(restartingApp, false))),
  ),
);

export function useAppUpdateReady() {
  return useAtomValue(updateDownloaded);
}

export function useLookForAppUpdate() {
  useAtomMount(lookWhenShown);
}

export function useAppUpdate() {
  const [checked, check] = useAtom(checkForUpdate);
  const [restarted, restart] = useAtom(restartApp);
  return {
    enabled: appUpdatesEnabled,
    ready: useAppUpdateReady(),
    checking: checked.waiting,
    current:
      AsyncResult.isSuccess(checked) &&
      !checked.waiting &&
      checked.value === 'by-person',
    failed: AsyncResult.isFailure(checked) && !checked.waiting,
    check: () => check('by-person'),
    restarting: restarted.waiting,
    restartFailed: AsyncResult.isFailure(restarted) && !restarted.waiting,
    restart: () => restart(undefined),
  };
}
