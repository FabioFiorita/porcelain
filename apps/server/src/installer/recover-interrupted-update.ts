import { Effect, FileSystem } from 'effect';
import {
  serviceIsHealthy,
  servicePlan,
  lockServiceDataDirectory,
  type InstallerContext,
} from './context.ts';
import {
  databaseMatchesBackup,
  restoreDatabase,
  pruneDatabaseBackupsAfterUpdate,
  validateDatabaseBackup,
} from './database-backup.ts';
import { InstalledServiceUnhealthyError } from './errors/installed-service-unhealthy-error.ts';
import { UpdatedServiceUnhealthyError } from './errors/updated-service-unhealthy-error.ts';
import { InterruptedUpdateUnrecoverableError } from './errors/interrupted-update-unrecoverable-error.ts';
import { RestoredServiceUnhealthyError } from './errors/restored-service-unhealthy-error.ts';
import { UpdateRecoveryError } from './errors/update-recovery-error.ts';
import { failureDetail } from './failure-detail.ts';
import { exists, syncPath, writeJsonFile } from './json-file.ts';
import {
  readInstalledRecord,
  readServiceConfiguration,
  readUpdateJournal,
  readUpdateRecord,
} from './records.ts';
import { recoveryPlan } from './recovery-plan.ts';
import {
  hasLinkedUpdateJournal,
  unlinkUpdateJournal,
} from './service-cutover.ts';

export type RecoveryOutcome = {
  recovered: boolean;
};

const NOTHING_RECOVERED: RecoveryOutcome = { recovered: false };
const RECOVERED: RecoveryOutcome = { recovered: true };

export const finishUpdate = Effect.fn('Installer.finishUpdate')(function* (
  context: InstallerContext,
  dataDirectory: string,
  progress: { from: string; target: string },
) {
  const fs = yield* FileSystem.FileSystem;
  const { paths } = context;
  yield* fs.remove(paths.previousRuntime, { recursive: true, force: true });
  yield* fs.remove(paths.nextRuntime, { recursive: true, force: true });
  yield* pruneDatabaseBackupsAfterUpdate(paths.backups);
  yield* writeJsonFile(paths.updateRecord, { ...progress, stage: 'updated' });
  yield* unlinkUpdateJournal(dataDirectory, paths.updateJournal);
  yield* fs.remove(paths.updateJournal, { force: true });
});

export const recoverInterruptedUpdate = Effect.fn(
  'Installer.recoverInterruptedUpdate',
)(function* (context: InstallerContext) {
  const fs = yield* FileSystem.FileSystem;
  const { paths, systemd } = context;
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
  const plan = recoveryPlan({
    journal,
    rolledBack: rollback !== undefined,
    runtimeExists: yield* exists(paths.runtime),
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
  let committed = plan === 'finish-update';
  if (!committed && plan !== 'finish-rollback') {
    const wasRunning = (yield* systemd.probe()).running;
    if (wasRunning) yield* systemd.stop();
    const outcome = yield* Effect.gen(function* () {
      const { directory, lock } = yield* lockServiceDataDirectory(
        context,
        configuration.dataDirectory,
        'recover',
      );
      if ((yield* readUpdateJournal(paths.updateJournal))?.healthy === true)
        return 'committed' as const;
      const linked = yield* hasLinkedUpdateJournal(
        directory,
        paths.updateJournal,
      );
      if (
        (!linked || lock.witness !== journal.backup) &&
        !(yield* databaseMatchesBackup(directory, journal.backup))
      ) {
        if (!linked) return 'legacy-mismatch' as const;
        return yield* Effect.fail(
          new UpdateRecoveryError({
            detail:
              'The database changed after the update backup. The current database was kept. If the replacement is installed, resolve its startup error, start it with `systemctl --user start porcelain.service`, and retry `porcelain service recover`.',
          }),
        );
      }
      if (linked) yield* restoreDatabase(directory, journal.backup);
      else yield* validateDatabaseBackup(directory, journal.backup);
      if (plan === 'restore-previous') {
        yield* fs.remove(paths.runtime, { recursive: true, force: true });
        yield* fs.rename(paths.previousRuntime, paths.runtime);
      }
      yield* writeJsonFile(paths.installed, journal.installed);
      yield* systemd.write(servicePlan(context, configuration));
      yield* fs.rename(paths.updateJournal, paths.rollbackJournal);
      return 'rolled-back' as const;
    }).pipe(Effect.scoped);
    if (outcome === 'legacy-mismatch') {
      let detail =
        'The database changed after the update backup. The current database was kept. This older update journal cannot establish that rollback is safe.';
      if (wasRunning) {
        const restart = yield* Effect.gen(function* () {
          yield* systemd.start();
          if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
            return yield* Effect.fail(new InstalledServiceUnhealthyError());
        }).pipe(Effect.result);
        detail +=
          restart._tag === 'Failure'
            ? ` Could not bring the running service back: ${failureDetail(restart.failure)}`
            : ' The service was restarted with the current database.';
      }
      return yield* Effect.fail(new UpdateRecoveryError({ detail }));
    }
    committed = outcome === 'committed';
  }
  if (committed) {
    if (!(yield* systemd.probe()).running) yield* systemd.start();
    if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
      return yield* Effect.fail(new UpdatedServiceUnhealthyError());
    yield* finishUpdate(context, configuration.dataDirectory, progress);
    return 'updated' as const;
  }
  yield* syncPath(paths.root);
  yield* unlinkUpdateJournal(configuration.dataDirectory, paths.updateJournal);
  if (!(yield* systemd.probe()).running) yield* systemd.start();
  if (!(yield* serviceIsHealthy(context, configuration.dataDirectory)))
    return yield* Effect.fail(new RestoredServiceUnhealthyError());
  yield* fs.remove(paths.nextRuntime, { recursive: true, force: true });
  if (
    plan !== 'finish-rollback' ||
    (yield* readUpdateRecord(paths.updateRecord))?.stage !== 'updated'
  )
    yield* writeJsonFile(paths.updateRecord, {
      ...progress,
      stage: 'failed',
      reason: `The update was interrupted, so Porcelain went back to ${journal.installed.version} and the database it had before the update.`,
    });
  yield* fs.remove(paths.rollbackJournal, { force: true });
  return 'rolled-back' as const;
});

export const recoverService = Effect.fn('Installer.recoverService')(function* (
  context: InstallerContext,
) {
  const interrupted = yield* recoverInterruptedUpdate(context);
  if (interrupted !== undefined) return RECOVERED;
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
