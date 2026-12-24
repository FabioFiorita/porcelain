import { Data, Effect } from 'effect';
import type { DesktopAppUpdateState } from '@porcelain/contracts/desktop';

export class AppUpdateError extends Data.TaggedError('AppUpdateError')<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

type Release = { readonly version: string };

export type Updater = {
  checkForUpdates: () => Promise<{
    readonly isUpdateAvailable: boolean;
    readonly updateInfo: Release;
  } | null>;
  downloadUpdate: () => Promise<unknown>;
  on: (event: 'error', listener: (error: Error) => void) => unknown;
};

function failure(error: unknown, fallback: string): AppUpdateError {
  return new AppUpdateError({
    message: error instanceof Error ? error.message : fallback,
    cause: error,
  });
}

export function openAppUpdate(
  updater: Updater | undefined,
  receive: (state: DesktopAppUpdateState) => void,
) {
  let state: DesktopAppUpdateState =
    updater === undefined ? { status: 'unavailable' } : { status: 'idle' };
  let refreshing = false;
  const read = () => state;
  const publish = (next: DesktopAppUpdateState) => {
    state = next;
    receive(next);
  };
  const underway = () =>
    state.status === 'downloading' ||
    state.status === 'ready' ||
    state.status === 'installing';
  const busy = () => state.status === 'checking' || underway();
  updater?.on('error', (error) => {
    if (refreshing && !busy()) return;
    publish({ status: 'error', message: error.message });
  });
  const download = Effect.fn('AppUpdate.download')(function* (
    feed: Updater,
    version: string,
  ) {
    publish({ status: 'downloading', version });
    yield* Effect.tryPromise({
      try: () => feed.downloadUpdate(),
      catch: (error) => failure(error, 'The app update did not download'),
    }).pipe(
      Effect.match({
        onSuccess: () => publish({ status: 'ready', version }),
        onFailure: ({ message }) => publish({ status: 'error', message }),
      }),
    );
  });
  const look = Effect.fn('AppUpdate.look')(function* (feed: Updater) {
    const result = yield* Effect.tryPromise({
      try: () => feed.checkForUpdates(),
      catch: (error) => failure(error, 'Could not check for an app update'),
    });
    if (underway()) return;
    if (result === null) publish({ status: 'unavailable' });
    else if (result.isUpdateAvailable)
      yield* Effect.forkDetach(download(feed, result.updateInfo.version), {
        startImmediately: true,
      });
    else publish({ status: 'idle' });
  });
  const check = Effect.fn('AppUpdate.check')(function* () {
    if (underway()) return;
    publish({ status: 'checking' });
    if (updater === undefined) publish({ status: 'unavailable' });
    else
      yield* look(updater).pipe(
        Effect.catch(({ message }) =>
          Effect.sync(() => publish({ status: 'error', message })),
        ),
      );
  });
  const refresh = Effect.fn('AppUpdate.refresh')(function* () {
    if (updater === undefined || refreshing || busy()) return;
    refreshing = true;
    yield* look(updater).pipe(
      Effect.catch(({ message }) =>
        Effect.sync(() => {
          process.stderr.write(
            `Porcelain: app update not checked: ${message}\n`,
          );
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          refreshing = false;
        }),
      ),
    );
  });
  const install = Effect.fn('AppUpdate.install')(function* (
    restart: Effect.Effect<boolean>,
  ) {
    if (state.status !== 'ready')
      return yield* new AppUpdateError({
        message: 'No app update is ready to install',
      });
    const { version } = state;
    publish({ status: 'installing', version });
    if (yield* restart) return;
    publish({ status: 'ready', version });
    return yield* new AppUpdateError({
      message: 'Porcelain did not restart. The update is still ready.',
    });
  });
  return { read, check, refresh, install };
}
