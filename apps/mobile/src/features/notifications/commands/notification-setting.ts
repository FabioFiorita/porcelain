import { useAtomRefresh, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Effect } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { PreferencesStore } from '@porcelain/client/preferences';
import { clientRuntime } from '../../../shared/application/store';
import { requestPushPermission } from '../adapters/push-notifications';
import { pushPermission } from '../queries/push-permission';
import { pushRegistration } from './registration';

const notifyWalkthroughReady = clientRuntime.fn((on: boolean, get) =>
  Effect.gen(function* () {
    if (on) {
      yield* Effect.promise(requestPushPermission);
      get.refresh(pushPermission);
    }
    const preferences = yield* PreferencesStore;
    yield* preferences.change({ notifyWalkthroughReady: on });
    get.refresh(pushRegistration);
  }),
);

export function useNotificationSetting() {
  const permission = useAtomValue(pushPermission);
  const registration = useAtomValue(pushRegistration);
  return {
    permission: AsyncResult.isSuccess(permission)
      ? permission.value
      : undefined,
    failed: AsyncResult.isFailure(registration) && !registration.waiting,
    missed: AsyncResult.isSuccess(registration)
      ? registration.value.missed
      : [],
    turn: useAtomSet(notifyWalkthroughReady),
    tryAgain: useAtomRefresh(pushRegistration),
  };
}
