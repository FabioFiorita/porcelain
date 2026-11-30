import { Effect, FileSystem, Path, Schema } from 'effect';
import type { ServerSettings } from '../config/server-settings.ts';
import type { DirectoryLock } from '../ports/directory-lock.ts';
import { databaseMatchesBackup, restoreDatabase } from './database-backup.ts';
import { exists, syncPath, writeJsonFile } from './json-file.ts';
import {
  readInstalledRecord,
  readServiceConfiguration,
  readUpdateJournal,
} from './records.ts';
import { servicePathsAt } from './paths.ts';
import { runtimePackageRoot } from './persistent-runtime.ts';

export type ServiceRuntimeIdentity = {
  packageRoot: string | undefined;
  version: string | undefined;
};

const journalLink = (directory: string, pathApi: Path.Path) =>
  pathApi.join(directory, 'service-update.json');

const readJournalLink = Effect.fn('ServiceCutover.readJournalLink')(function* (
  directory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const pathApi = yield* Path.Path;
  return yield* fs
    .readLink(journalLink(directory, pathApi))
    .pipe(
      Effect.catchReason('PlatformError', 'NotFound', () =>
        Effect.succeed(undefined),
      ),
    );
});

export const hasLinkedUpdateJournal = Effect.fn(
  'ServiceCutover.hasLinkedJournal',
)((directory: string, journal: string) =>
  readJournalLink(directory).pipe(Effect.map((linked) => linked === journal)),
);

export const linkUpdateJournal = Effect.fn('ServiceCutover.linkJournal')(
  function* (directory: string, journal: string) {
    const fs = yield* FileSystem.FileSystem;
    const pathApi = yield* Path.Path;
    if (!(yield* hasLinkedUpdateJournal(directory, journal)))
      yield* fs.symlink(journal, journalLink(directory, pathApi));
    yield* syncPath(directory);
  },
);

export const unlinkUpdateJournal = Effect.fn('ServiceCutover.unlinkJournal')(
  function* (directory: string, journal: string) {
    const fs = yield* FileSystem.FileSystem;
    const pathApi = yield* Path.Path;
    if (yield* hasLinkedUpdateJournal(directory, journal))
      yield* fs.remove(journalLink(directory, pathApi), { force: true });
  },
);

export class ServiceCutoverBlockedError extends Schema.TaggedError<ServiceCutoverBlockedError>()(
  'ServiceCutoverBlockedError',
  {},
) {
  override get message() {
    return 'A service update owns this data directory. Run `porcelain service recover` to finish it.';
  }
}

export const prepareServiceCutover = Effect.fn('ServiceCutover.prepare')(
  function* (
    settings: ServerSettings,
    identity: ServiceRuntimeIdentity | undefined,
    lock: DirectoryLock,
  ) {
    const path = yield* readJournalLink(settings.dataDirectory);
    if (path === undefined) return;
    const journal = yield* readUpdateJournal(path);
    if (journal === undefined) return;
    const pathApi = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const services = yield* Effect.context<FileSystem.FileSystem | Path.Path>();
    const root = pathApi.dirname(path);
    const paths = servicePathsAt(root, pathApi);
    if (journal.healthy === true)
      return { commit: () => syncPath(root), abort: Effect.void };
    if (
      identity === undefined ||
      identity.version === undefined ||
      identity.version !== journal.target ||
      !(yield* exists(paths.previousRuntime)) ||
      (yield* readInstalledRecord(paths.installed))?.version !==
        journal.target ||
      identity.packageRoot !==
        (yield* fs.realPath(runtimePackageRoot(paths.runtime, pathApi))) ||
      (yield* readServiceConfiguration(paths.configuration)).port !==
        settings.port
    )
      return yield* Effect.fail(new ServiceCutoverBlockedError());
    const directory = settings.dataDirectory;
    const canRestore =
      lock.witness === journal.backup ||
      (yield* databaseMatchesBackup(directory, journal.backup));
    if (canRestore && lock.witness !== journal.backup)
      yield* lock.recordWitness(journal.backup);
    const abort = Effect.gen(function* () {
      if (!canRestore) return;
      const pending = yield* readUpdateJournal(path);
      if (pending === undefined || pending.healthy === true) return;
      if (!(yield* databaseMatchesBackup(directory, journal.backup)))
        yield* restoreDatabase(directory, journal.backup);
      yield* lock.release;
    });
    return {
      commit: () => writeJsonFile(path, { ...journal, healthy: true }, true),
      abort: abort.pipe(Effect.provide(services)),
    };
  },
);
