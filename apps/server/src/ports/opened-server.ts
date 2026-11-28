import type { Effect } from 'effect';
import type { NetworkListener, SocketListener } from './closable-listener.ts';
import type { Job } from './job.ts';
export type OpenedServer = {
  jobs: readonly Job[];
  managedLanAtStartup: Effect.Effect<boolean>;
  network: NetworkListener;
  owner: SocketListener;
  close(): Effect.Effect<void>;
};
