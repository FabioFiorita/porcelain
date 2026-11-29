import type { Effect } from 'effect';
import type { NetworkListener, SocketListener } from './closable-listener.ts';
import type { Job } from './job.ts';
import type { Runtime } from './runtime.ts';
export type OpenedServer = {
  jobs: readonly Job[];
  managedLan: Runtime['managedLan'];
  network: NetworkListener;
  owner: SocketListener;
  close(): Effect.Effect<void>;
};
