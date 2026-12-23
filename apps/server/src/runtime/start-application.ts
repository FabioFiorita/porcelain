import { Effect, Exit, FileSystem, Scope, type Clock } from 'effect';
import { networkInterfaces } from 'node:os';
import type { HostPolicy, PairingReach } from '@porcelain/access/models';
import type { OwnerStatus } from '@porcelain/kernel/models';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import type { ServerSettings } from '../config/server-settings.ts';
import type { Job } from '../ports/job.ts';
import type { OpenedServer } from '../ports/opened-server.ts';
import type { OwnerProbe } from '../ports/owner-probe.ts';
import type { Runtime } from '../ports/runtime.ts';
import type { ClosableListener } from '../ports/closable-listener.ts';
import {
  acquireDataDirectoryLock,
  prepareDataDirectory,
} from './data-directory.ts';
import { DataDirectoryOwnedError } from './errors/data-directory-owned-error.ts';
import { OwnerSocketUnreadableError } from './errors/owner-socket-unreadable-error.ts';
import { restrictOwnerSocket } from './owner-socket.ts';
import { releaseInOrder } from './release-in-order.ts';
import { namePortInUse } from './startup-failure.ts';
import {
  prepareServiceCutover,
  type ServiceRuntimeIdentity,
} from '../installer/service-cutover.ts';

export type OpenServer = (input: {
  settings: ServerSettings;
  pairingReach: () => PairingReach;
  runtimeStatus: () => OwnerStatus;
}) => Effect.Effect<OpenedServer, never, Scope.Scope>;
type ApplicationStarter = {
  openServer: OpenServer;
  ownerProbe: OwnerProbe;
  clock: Clock.Clock;
  serviceRuntime?: ServiceRuntimeIdentity | undefined;
};
type RuntimeParts = {
  opened?: OpenedServer | undefined;
  jobs: Job[];
  listeners: ClosableListener[];
};

const shutDown = Effect.fn('Application.shutDown')(function* (
  parts: RuntimeParts,
) {
  const opened = parts.opened;
  const stopJobs = releaseInOrder(parts.jobs.map((job) => job.stop()));
  yield* releaseInOrder(
    opened
      ? [
          ...parts.listeners.map((listener) => listener.close()),
          stopJobs,
          opened.close(),
        ]
      : [stopJobs],
  );
});

function listeningOn(host: string): string[] {
  if (host !== '0.0.0.0' && host !== '::') return [host];
  const families = host === '0.0.0.0' ? ['IPv4'] : ['IPv4', 'IPv6'];
  return Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => families.includes(entry.family))
    .map((entry) => entry.address);
}

export const startApplication = Effect.fn('startApplication')(function* (
  settings: ServerSettings,
  starter: ApplicationStarter,
) {
  const fs = yield* FileSystem.FileSystem;
  const leaseScope = yield* Scope.fork(yield* Scope.Scope, 'sequential');
  const { host, port, allowedHosts, limits } = settings;
  const parts: RuntimeParts = { jobs: [], listeners: [] };
  const startup = Effect.scoped(
    Effect.gen(function* () {
      const directory = yield* prepareDataDirectory(settings.dataDirectory);
      const socketPath = ownerSocketPath(directory);
      const reach: { port: number; policy: HostPolicy } = {
        port: 0,
        policy: { allowedHosts, localAddresses: [] },
      };
      let status: OwnerStatus = {
        address: '',
        dataDirectory: directory,
        pid: process.pid,
      };
      const lock = yield* acquireDataDirectoryLock(
        directory,
        limits.locks,
        starter.clock,
        () => new DataDirectoryOwnedError(directory),
      ).pipe(Scope.provide(leaseScope));
      const probe = yield* starter.ownerProbe.probe({
        socketPath,
        timeoutMs: limits.owner.probeTimeoutMs,
      });
      if (probe.kind === 'running')
        return yield* Effect.fail(new DataDirectoryOwnedError(directory));
      if (probe.kind === 'unreadable')
        return yield* Effect.fail(
          new OwnerSocketUnreadableError(socketPath, probe.reason),
        );
      yield* fs.remove(socketPath, { force: true });
      const cutover = yield* prepareServiceCutover(
        { ...settings, dataDirectory: directory },
        starter.serviceRuntime,
        lock,
      );
      if (cutover !== undefined)
        yield* Scope.addFinalizerExit(leaseScope, (exit) =>
          Exit.isFailure(exit) ? cutover.abort.pipe(Effect.orDie) : Effect.void,
        );
      const applicationScope = yield* Scope.fork(leaseScope, 'sequential');
      parts.opened = yield* starter
        .openServer({
          settings: { ...settings, dataDirectory: directory },
          pairingReach: () => reach,
          runtimeStatus: () => status,
        })
        .pipe(Scope.provide(applicationScope));
      yield* Scope.addFinalizer(applicationScope, shutDown(parts));
      const opened = parts.opened;
      const startJobs = Effect.forEach(
        opened.jobs,
        (job) => {
          parts.jobs.push(job);
          return job.start();
        },
        { discard: true },
      );
      if (cutover === undefined) yield* startJobs;
      let acceptingRequests = false;
      const admit = cutover === undefined ? undefined : () => acceptingRequests;
      const network = yield* opened.network.start({ host, port }, admit).pipe(
        Scope.provide(applicationScope),
        Effect.catchDefect((error) => Effect.die(namePortInUse(error, port))),
      );
      parts.listeners.push(network);
      const address = network.address;
      status = { ...status, address };
      reach.port = Number(new URL(address).port);
      reach.policy = { allowedHosts, localAddresses: listeningOn(host) };
      const owner = yield* opened.owner
        .start({ path: socketPath }, admit)
        .pipe(Scope.provide(applicationScope));
      parts.listeners.push(owner);
      yield* restrictOwnerSocket(socketPath);
      if (cutover !== undefined) {
        yield* cutover.commit();
        acceptingRequests = true;
        yield* startJobs;
      }
      const close = yield* Effect.cached(Scope.close(leaseScope, Exit.void));
      return {
        address,
        socketPath,
        lanDisclosure: opened.lanDisclosure,
        close: () => close,
      } satisfies Runtime;
    }),
  );
  return yield* startup.pipe(
    Effect.onExit((exit) =>
      Exit.isFailure(exit) ? Scope.close(leaseScope, exit) : Effect.void,
    ),
    Effect.orDie,
  );
});
