import { useAtomValue, useAtomSet } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult, Atom } from 'effect/reactivity';
import {
  checkServiceUpdate,
  readServiceUpdate,
  settingsUpdatesVisible,
  settingsUpdateBatch,
  type ServiceUpdateTarget,
} from '@porcelain/client/access';
import { serviceUpdateCheckProblem } from '@porcelain/client/access/rules';
import { remoteConnectionState } from '../../../shared/application/store';

const serviceUpdates = Atom.make((get) => {
  get.addFinalizer(remoteConnectionState.subscribe(() => get.refreshSelf()));
  return remoteConnectionState.value.map(({ remote, connection }) => {
    if (connection.activeRoute) {
      get.addFinalizer(
        connection.activeRoute.subscribe(() => get.refreshSelf()),
      );
    }
    const result = get(readServiceUpdate(connection));
    const state = Option.getOrUndefined(AsyncResult.value(result));
    const target: ServiceUpdateTarget | undefined = state
      ? {
          kind: 'service',
          id: remote.environmentId,
          name: remote.name,
          connection,
          state,
          deviceId: connection.activeRoute?.value?.deviceId ?? remote.deviceId,
        }
      : undefined;
    return {
      remote,
      connection,
      result,
      target,
      confirmed: AsyncResult.isSuccess(result),
    };
  });
});

const checkServiceUpdates = Atom.fnSync((_: void, get) => {
  for (const { connection } of remoteConnectionState.value)
    get.set(checkServiceUpdate(connection), undefined);
});

export function useServiceUpdates() {
  const rows = useAtomValue(serviceUpdates);
  const check = useAtomSet(checkServiceUpdates);
  return {
    rows,
    checking: rows.some((row) => row.result.waiting),
    check: () => check(undefined),
    targets: rows.flatMap((row) =>
      row.target && row.confirmed ? [row.target] : [],
    ),
    failed: rows.some(
      (row) =>
        AsyncResult.isFailure(row.result) ||
        (row.target !== undefined &&
          serviceUpdateCheckProblem(row.target.state) !== undefined),
    ),
  };
}

export function useUpdatesIndicator() {
  const { targets } = useServiceUpdates();
  const batch = useAtomValue(settingsUpdateBatch);
  return {
    running: batch.running,
    visible: settingsUpdatesVisible(targets, batch),
  };
}
