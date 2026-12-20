import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import type {
  EnvironmentIcon,
  RenameEnvironmentResponse,
} from '@porcelain/contracts/access';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import {
  porcelainClient,
  type PorcelainApi,
} from '../../../shared/api/client.ts';
import {
  InventoryState,
  inventoryRuntime,
} from '../../projects/store/inventory.ts';

function changeLabel<A, E>(
  request: (
    api: PorcelainApi['administration'],
    value: A,
  ) => Effect.Effect<RenameEnvironmentResponse, E>,
  preview: (
    environment: RenameEnvironmentResponse,
    value: A,
  ) => RenameEnvironmentResponse,
) {
  return Atom.family((connection: RuntimeConnection) =>
    inventoryRuntime(connection).fn(
      (value: A) =>
        Effect.gen(function* () {
          const client = yield* porcelainClient(connection);
          const inventory = yield* InventoryState;
          return yield* inventory.confirm(
            client.request((api) => request(api.administration, value)),
            (current, environment) => ({ ...current, environment }),
            (current) => ({
              ...current,
              environment: preview(current.environment, value),
            }),
          );
        }),
      { concurrent: true },
    ),
  );
}

export const renameEnvironment = changeLabel(
  (api, name: string | null) => api.renameEnvironment({ payload: { name } }),
  (environment, name) =>
    name === null
      ? environment
      : { ...environment, name: name.trim(), custom: true },
);

export const setEnvironmentIcon = changeLabel(
  (api, icon: EnvironmentIcon | null) =>
    api.setEnvironmentIcon({ payload: { icon } }),
  ({ name, custom }, icon) =>
    icon === null ? { name, custom } : { name, custom, icon },
);
