import { DateTime, Effect, FileSystem } from 'effect';
import {
  acquireDataDirectoryLock,
  canonicalDataDirectory,
} from '../runtime/data-directory.ts';
import {
  serviceIsHealthy,
  servicePlan,
  type InstallerContext,
} from './context.ts';
import {
  backupLocation,
  restoreDatabase,
  pruneDatabaseBackupsAfterUpdate,
} from './database-backup.ts';
import { DataDirectoryBusyError } from './errors/data-directory-busy-error.ts';
import { InstalledServiceUnhealthyError } from './errors/installed-service-unhealthy-error.ts';
import { UpdatedServiceUnhealthyError } from './errors/updated-service-unhealthy-error.ts';
import { InterruptedUpdateUnrecoverableError } from './errors/interrupted-update-unrecoverable-error.ts';
import { RestoredServiceUnhealthyError } from './errors/restored-service-unhealthy-error.ts';
import { exists, writeJsonFile } from './json-file.ts';
import {
  readInstalledRecord,
  readServiceConfiguration,
  readUpdateJournal,
  readUpdateRecord,
} from './records.ts';
import { recoveryPlan } from './recovery-plan.ts';

export type RecoveryOutcome = {
  recovered: boolean;
  databaseArchive?: string;
};

type InterruptedUpdateOutcome =
  | { state: 'updated' }
  | { state: 'rolled-back'; databaseArchive: string | undefined };

const NOTHING_RECOVERED: RecoveryOutcome = { recovered: false };
const RECOVERED: RecoveryOutcome = { recovered: true };

export const recoverInterruptedUpdate = Effect.fn(
  'Installer.recoverInterruptedUpdate',
)(function* (context: InstallerContext) {
  const fs = yield* FileSystem.FileSystem;
  const { paths, systemd, pathApi } = context;
  const pending = yield* readUpdateJournal(paths.updateJournal);
  const rollback =
    pending === undefined
      ? yield* readUpdateJournal(paths.rollbackJournal)
      : undefined;
  if (
    rollback !== undefined &&
    (yield* readInstalledRecord(paths.installed))?.version !==
      rollback.installed.version
  ) {
    yield* fs.remove(paths.rollbackJournal, { force: true });
    return;
  }
  const journal = pending ?? rollback;
  const runtimeExists = yield* exists(paths.runtime);
  const plan = recoveryPlan({
    journal,
    rolledBack: rollback !== undefined,
    runtimeExists,
    previousExists: yield* exists(paths.previousRuntime),
  });
  if (plan === 'nothing') return;
  if (plan === 'discard-previous') {
    yield* fs.remove(paths.previousRuntime, { recursive: true, force: true });
    return;
  }
  if (plan === 'unrecoverable' || journal === undefined)
    return yield* Effect.fail(new InterruptedUpdateUnrecoverableError());
  const configuration = yield* readServiceConfiguration(paths.configuration);
  const progress = {
    from: journal.installed.version,
    target: journal.target ?? '',
  };
  const archive = pathApi.join(
    paths.recoveryDatabases,
    `${pathApi.basename(journal.backup)}.before-rollback`,
  );
  const running = (yield* systemd.probe()).running;
  const replacementHealthy =
    plan === 'restore-previous' &&
    runtimeExists &&
    running &&
    !(yield* exists(archive)) &&
    journal.target !== undefined &&
    (yield* readInstalledRecord(paths.installed))?.version === journal.target &&
    (yield* serviceIsHealthy(context, configuration.dataDirectory));
  if (plan === 'finish-update') {
    if (!running) yield* systemd.start();
    if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
      return yield* Effect.fail(new UpdatedServiceUnhealthyError());
  }
  if (replacementHealthy)
    yield* writeJsonFile(paths.updateJournal, { ...journal, healthy: true });
  if (plan === 'finish-update' || replacementHealthy) {
    yield* fs.remove(paths.previousRuntime, { recursive: true, force: true });
    yield* fs.remove(paths.nextRuntime, { recursive: true, force: true });
    yield* pruneDatabaseBackupsAfterUpdate(paths.backups);
    yield* writeJsonFile(paths.updateRecord, { ...progress, stage: 'updated' });
    yield* fs.remove(paths.updateJournal, { force: true });
    return { state: 'updated' } satisfies InterruptedUpdateOutcome;
  }
  if (plan !== 'finish-rollback') {
    if (running) yield* systemd.stop();
    yield* Effect.gen(function* () {
      const directory = yield* canonicalDataDirectory(
        configuration.dataDirectory,
      );
      yield* acquireDataDirectoryLock(
        directory,
        context.limits.locks,
        context.clock,
        () =>
          new DataDirectoryBusyError({ state: 'running', phase: 'recover' }),
      );
      const snapshot = backupLocation(
        archive,
        DateTime.formatIso(
          DateTime.makeUnsafe(context.clock.currentTimeMillisUnsafe()),
        ),
        'database',
        pathApi,
      );
      yield* restoreDatabase(directory, journal.backup, snapshot);
      if (plan === 'restore-previous') {
        yield* fs.remove(paths.runtime, { recursive: true, force: true });
        yield* fs.rename(paths.previousRuntime, paths.runtime);
      }
      yield* writeJsonFile(paths.installed, journal.installed);
      yield* systemd.write(servicePlan(context, configuration));
      yield* fs.rename(paths.updateJournal, paths.rollbackJournal);
    }).pipe(Effect.scoped);
  }
  if (!(yield* systemd.probe()).running) yield* systemd.start();
  if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
    return yield* Effect.fail(new RestoredServiceUnhealthyError());
  yield* fs.remove(paths.nextRuntime, { recursive: true, force: true });
  const databaseArchive = (yield* exists(archive)) ? archive : undefined;
  if (
    plan !== 'finish-rollback' ||
    (yield* readUpdateRecord(paths.updateRecord))?.stage !== 'updated'
  )
    yield* writeJsonFile(paths.updateRecord, {
      ...progress,
      stage: 'failed',
      reason: `The update was interrupted, so Porcelain went back to ${journal.installed.version} and the database it had before the update.${databaseArchive === undefined ? '' : ` Database before rollback preserved in "${databaseArchive}".`}`,
    });
  yield* fs.remove(paths.rollbackJournal, { force: true });
  return {
    state: 'rolled-back',
    databaseArchive,
  } satisfies InterruptedUpdateOutcome;
});

export const recoverService = Effect.fn('Installer.recoverService')(function* (
  context: InstallerContext,
) {
  const interrupted = yield* recoverInterruptedUpdate(context);
  if (interrupted?.state === 'updated') return RECOVERED;
  if (interrupted?.state === 'rolled-back')
    return interrupted.databaseArchive === undefined
      ? RECOVERED
      : { recovered: true, databaseArchive: interrupted.databaseArchive };
  if (!(yield* exists(context.paths.installed))) return NOTHING_RECOVERED;
  const running = (yield* context.systemd.probe()).running;
  const configuration = yield* readServiceConfiguration(
    context.paths.configuration,
  );
  if (!running) yield* context.systemd.start();
  if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
    return yield* Effect.fail(new InstalledServiceUnhealthyError());
  return running ? NOTHING_RECOVERED : RECOVERED;
});
