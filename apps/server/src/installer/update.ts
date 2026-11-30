import { DateTime, Effect, FileSystem } from 'effect';
import { probeOwner } from './service-health.ts';
import { ownerSocketPath } from '../config/owner-socket-settings.ts';
import {
  serviceIsHealthy,
  servicePlan,
  lockServiceDataDirectory,
  type InstallerContext,
} from './context.ts';
import { backupDatabase, backupLocation } from './database-backup.ts';
import { DataDirectoryBusyError } from './errors/data-directory-busy-error.ts';
import { NotInstalledError } from './errors/not-installed-error.ts';
import { PreviousServiceUnhealthyError } from './errors/previous-service-unhealthy-error.ts';
import { ServiceDowngradeError } from './errors/service-downgrade-error.ts';
import { UpdatedServiceUnhealthyError } from './errors/updated-service-unhealthy-error.ts';
import { UpdateFailedError } from './errors/update-failed-error.ts';
import { UpdateRecoveryError } from './errors/update-recovery-error.ts';
import { UpdateRestartError } from './errors/update-restart-error.ts';
import { failureDetail } from './failure-detail.ts';
import { exists, writeJsonFile } from './json-file.ts';
import { installRuntime } from './persistent-runtime.ts';
import {
  writePorcelainCommand,
  type CommandOutcome,
} from './porcelain-command.ts';
import {
  readInstalledRecord,
  readServiceConfiguration,
  readUpdateJournal,
  type InstalledRecord,
  type ServiceConfiguration,
} from './records.ts';
import {
  finishUpdate,
  recoverInterruptedUpdate,
} from './recover-interrupted-update.ts';
import { linkUpdateJournal } from './service-cutover.ts';
import { isDowngrade } from './version-policy.ts';

export type UpdateOutcome = {
  backup: string;
  command: CommandOutcome;
};

const restartPrevious = Effect.fn('Installer.restartPrevious')(function* (
  context: InstallerContext,
  dataDirectory: string,
) {
  yield* context.systemd.start();
  if (!(yield* serviceIsHealthy(context, dataDirectory)))
    return yield* Effect.fail(new PreviousServiceUnhealthyError());
});

export const update = Effect.fn('Installer.update')(function* (
  context: InstallerContext,
  allowDowngrade: boolean,
) {
  const { paths } = context;
  let progress = { from: '', target: context.packageVersion };
  return yield* Effect.gen(function* () {
    yield* recoverInterruptedUpdate(context);
    const installed = yield* readInstalledRecord(paths.installed);
    if (installed === undefined)
      return yield* Effect.fail(new NotInstalledError());
    progress = { ...progress, from: installed.version };
    if (
      !allowDowngrade &&
      (yield* isDowngrade(context.packageVersion, installed.version))
    )
      return yield* Effect.fail(
        new ServiceDowngradeError({
          installed: installed.version,
          candidate: context.packageVersion,
        }),
      );
    const configuration = yield* readServiceConfiguration(paths.configuration);
    const command = yield* writePorcelainCommand(context);
    yield* writeJsonFile(paths.updateRecord, {
      ...progress,
      stage: 'installing',
    });
    const backup = yield* replaceRuntime(
      context,
      configuration,
      installed,
      () =>
        writeJsonFile(paths.updateRecord, { ...progress, stage: 'restarting' }),
    );
    const outcome: UpdateOutcome = { backup, command };
    return outcome;
  }).pipe(
    Effect.catch(
      Effect.fn('Installer.recordFailedUpdate')(function* (error) {
        yield* writeJsonFile(paths.updateRecord, {
          ...progress,
          stage: 'failed',
          reason: failureDetail(error),
        });
        return yield* Effect.fail(error);
      }),
    ),
  );
});

const replaceRuntime = Effect.fn('Installer.replaceRuntime')(function* (
  context: InstallerContext,
  configuration: ServiceConfiguration,
  installed: InstalledRecord,
  restarting: () => ReturnType<typeof writeJsonFile>,
) {
  const fs = yield* FileSystem.FileSystem;
  const { paths, systemd, runner } = context;
  const staging = paths.nextRuntime;
  const previous = paths.previousRuntime;
  const backup = backupLocation(
    paths.backups,
    DateTime.formatIso(
      DateTime.makeUnsafe(context.clock.currentTimeMillisUnsafe()),
    ),
    installed.version,
    context.pathApi,
  );
  yield* installRuntime(
    runner,
    context.nodeExecutable,
    context.packageRoot,
    staging,
    context.packageVersion,
  );
  let stopped = false;
  let replaced = false;
  const recovered = yield* Effect.gen(function* () {
    yield* restarting();
    yield* systemd.stop();
    stopped = true;
    yield* Effect.gen(function* () {
      const { directory } = yield* lockServiceDataDirectory(
        context,
        configuration.dataDirectory,
        'update',
      );
      const socket = yield* probeOwner(context.ownerProbe, {
        socketPath: ownerSocketPath(directory),
        timeoutMs: context.limits.owner.quickProbeTimeoutMs,
      });
      if (socket.kind !== 'absent')
        return yield* Effect.fail(
          new DataDirectoryBusyError({ state: socket.kind, phase: 'update' }),
        );
      yield* backupDatabase(directory, backup);
      yield* linkUpdateJournal(directory, paths.updateJournal);
      yield* writeJsonFile(
        paths.updateJournal,
        {
          installed,
          backup,
          target: context.packageVersion,
        },
        true,
      );
      yield* fs.rename(paths.runtime, previous);
      replaced = true;
      yield* fs.rename(staging, paths.runtime);
      yield* writeJsonFile(paths.installed, {
        version: context.packageVersion,
      });
      yield* systemd.write(servicePlan(context, configuration));
    }).pipe(Effect.scoped);
    yield* systemd.enableAndStart();
    if (
      !(yield* serviceIsHealthy(context, configuration.dataDirectory)) ||
      (yield* readUpdateJournal(paths.updateJournal))?.healthy !== true
    )
      return yield* Effect.fail(new UpdatedServiceUnhealthyError());
    return false;
  }).pipe(
    Effect.catch(
      Effect.fn('Installer.rollbackUpdate')(function* (error) {
        if (yield* exists(paths.updateJournal)) {
          const outcome = yield* recoverInterruptedUpdate(context).pipe(
            Effect.mapError((recoveryError) =>
              recoveryError instanceof UpdateRecoveryError
                ? recoveryError
                : new UpdateRecoveryError({
                    detail: failureDetail(recoveryError),
                  }),
            ),
          );
          if (outcome === 'updated') return true;
        } else if (stopped) {
          yield* restartPrevious(context, configuration.dataDirectory).pipe(
            Effect.mapError(
              (recoveryError) =>
                new UpdateRestartError({
                  detail: failureDetail(recoveryError),
                }),
            ),
          );
        }
        const recovery = replaced
          ? 'the previous runtime and database were restored'
          : stopped
            ? 'the previous runtime was restarted before replacement'
            : 'the installed service was left unchanged';
        return yield* Effect.fail(
          new UpdateFailedError({
            recovery: recovery,
            detail: failureDetail(error),
          }),
        );
      }),
    ),
    Effect.ensuring(
      fs.remove(staging, { recursive: true, force: true }).pipe(Effect.orDie),
    ),
  );
  if (!recovered)
    yield* finishUpdate(context, configuration.dataDirectory, {
      from: installed.version,
      target: context.packageVersion,
    });
  return backup;
});
