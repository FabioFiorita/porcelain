import type { Effect } from 'effect';
export type Runtime = {
  address: string;
  socketPath: string;
  managedLanAtStartup: Effect.Effect<boolean>;
  close(): Effect.Effect<void>;
};
