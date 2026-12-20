import { Effect, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { SetFilePreferenceRequest } from '@porcelain/contracts/projects';
import type { RuntimeConnection } from '../../../shared/api/connection.ts';
import { porcelainClient } from '../../../shared/api/client.ts';
import {
  FilePreferencesState,
  filePreferencesRuntime,
} from '../store/file-preferences.ts';

export const setFilePreference = Atom.family(
  ({
    connection,
    projectId,
  }: {
    connection: RuntimeConnection;
    projectId: string;
  }) =>
    filePreferencesRuntime({ connection, projectId }).fn(
      (input: SetFilePreferenceRequest) =>
        Effect.gen(function* () {
          const client = yield* porcelainClient(connection);
          const preferences = yield* FilePreferencesState;
          return yield* preferences.confirm(
            client.request((api) =>
              api.projects.setFilePreference({
                params: { projectId },
                payload: input,
              }),
            ),
            (_, answer) => Option.some(answer),
            ({ preferences }) => {
              const byPath = new Map(
                preferences.map((entry) => [entry.path, entry]),
              );
              const next = {
                path: input.path,
                pinned: false,
                hidden: false,
                ...byPath.get(input.path),
                [input.flag]: input.value,
              };
              if (next.hidden || next.pinned) byPath.set(input.path, next);
              else byPath.delete(input.path);
              return { preferences: [...byPath.values()] };
            },
          );
        }),
      { concurrent: true },
    ),
);
