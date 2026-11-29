import type { Effect } from 'effect';
export type Runtime = {
  address: string;
  socketPath: string;
  managedLan: {
    initiallyListening: Effect.Effect<boolean>;
    listening: Effect.Effect<void>;
  };
  close(): Effect.Effect<void>;
};
