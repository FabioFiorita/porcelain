import { Atom } from 'effect/reactivity';
import { porcelainClient, requestApi } from '../../../shared/api/client.ts';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';

export const setNotifications = Atom.family((connection: RuntimeConnection) =>
  porcelainClient(connection).runtime.fn((token: string | null) =>
    requestApi(connection, (api) =>
      api.session.setNotifications({ payload: { token } }),
    ),
  ),
);
