import { Effect, Exit } from 'effect';
import { Atom } from 'effect/reactivity';
import { setNotifications } from '@porcelain/client/access';
import { demoRemote } from '../../../shared/adapters/demo-data';
import { statusActivity } from '../../../shared/adapters/status-activity';
import {
  preferencesState,
  remoteConnectionState,
} from '../../../shared/application/store';
import {
  readPushPermission,
  readPushToken,
  stopPush,
} from '../adapters/push-notifications';
import { pushNotificationsSupported } from '../adapters/push-platform';

const notifyWanted = Atom.make((get) => {
  get.addFinalizer(preferencesState.subscribe(() => get.refreshSelf()));
  const { status, preferences } = preferencesState.value;
  return status === 'ready' ? preferences.notifyWalkthroughReady : undefined;
});

export const pushRegistration = Atom.make((get) => {
  const wanted = pushNotificationsSupported ? get(notifyWanted) : undefined;
  const again = () => get.refreshSelf();
  const computers = remoteConnectionState.value.filter(
    ({ remote }) => remote.environmentId !== demoRemote.environmentId,
  );
  get.addFinalizer(remoteConnectionState.subscribe(again));
  for (const { connection } of computers)
    if (connection.activeRoute)
      get.addFinalizer(connection.activeRoute.subscribe(again));
  get.addFinalizer(
    statusActivity.subscribe(() => {
      if (statusActivity.isActive()) again();
    }),
  );
  return Effect.gen(function* () {
    const permission = yield* Effect.promise(readPushPermission);
    if (wanted === undefined || permission === 'not-asked')
      return { missed: [] };
    const token =
      wanted && permission === 'allowed'
        ? yield* Effect.tryPromise(readPushToken)
        : yield* Effect.tryPromise(stopPush).pipe(
            Effect.ignore,
            Effect.as(null),
          );
    const answers = yield* Effect.forEach(
      computers,
      ({ remote, connection }) =>
        Effect.map(
          Effect.exit(get.setResult(setNotifications(connection), token)),
          (exit) => (Exit.isSuccess(exit) ? [] : [remote.name]),
        ),
      { concurrency: 'unbounded' },
    );
    return { missed: answers.flat() };
  });
});
