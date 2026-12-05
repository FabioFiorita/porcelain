import { Effect, type Path, type Clock } from 'effect';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import type { CommandRunner } from './command-runner.ts';
import type { ServicePaths } from './paths.ts';
import { runtimeEntryPoint } from './persistent-runtime.ts';
import type { ServiceConfiguration } from './records.ts';
import type { Limits } from '../config/limits.ts';
import type { OwnerProbe } from '../ports/owner-probe.ts';
import { waitForHealthyService } from './service-health.ts';
import type { SystemdService } from './systemd-service.ts';
import type { ServicePlan } from './systemd-unit.ts';
import {
  acquireDataDirectoryLock,
  canonicalDataDirectory,
} from '../runtime/data-directory.ts';
import { DataDirectoryBusyError } from './errors/data-directory-busy-error.ts';

export type InstallerContext = {
  paths: ServicePaths;
  pathApi: Path.Path;
  runner: CommandRunner;
  systemd: SystemdService;
  packageRoot: string;
  packageVersion: string;
  nodeExecutable: string;
  searchPath: string;
  hostSearchPath: string;
  ownerProbe: OwnerProbe;
  clock: Clock.Clock;
  limits: Pick<Limits, 'installer' | 'locks' | 'owner'>;
};

export function servicePlan(
  context: InstallerContext,
  configuration: ServiceConfiguration,
): ServicePlan {
  return {
    nodeExecutable: context.nodeExecutable,
    entryPoint: runtimeEntryPoint(context.paths.runtime, context.pathApi),
    dataDirectory: configuration.dataDirectory,
    port: configuration.port,
    logDirectory: context.paths.logs,
    stdoutLog: context.paths.stdoutLog,
    stderrLog: context.paths.stderrLog,
    searchPath: context.searchPath,
  };
}

export const serviceIsHealthy = Effect.fn('Installer.serviceIsHealthy')((
  context: InstallerContext,
  dataDirectory: string,
) => {
  return waitForHealthyService({
    ownerProbe: context.ownerProbe,
    socketPath: ownerSocketPath(dataDirectory),
    dataDirectory,
    processId: () => context.systemd.processId(),
    probeTimeoutMs: context.limits.owner.quickProbeTimeoutMs,
    attempts: context.limits.installer.health.attempts,
    intervalMs: context.limits.installer.health.intervalMs,
  });
});

export const lockServiceDataDirectory = Effect.fn(
  'Installer.lockServiceDataDirectory',
)(function* (
  context: InstallerContext,
  dataDirectory: string,
  phase: 'update' | 'recover',
) {
  const directory = yield* canonicalDataDirectory(dataDirectory);
  const lock = yield* acquireDataDirectoryLock(
    directory,
    context.limits.locks,
    context.clock,
    () => new DataDirectoryBusyError({ state: 'running', phase }),
  );
  return { directory, lock };
});
