import type { Effect } from 'effect';
export type Runtime = {
  address: string;
  socketPath: string;
  lanDisclosure: {
    listeningAtStartup: Effect.Effect<boolean>;
    firstListen: Effect.Effect<void>;
  };
  close(): Effect.Effect<void>;
};
