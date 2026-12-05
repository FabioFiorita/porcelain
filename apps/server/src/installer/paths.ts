import type { Path } from 'effect';

export type ServicePaths = {
  root: string;
  runtime: string;
  nextRuntime: string;
  previousRuntime: string;
  updateJournal: string;
  rollbackJournal: string;
  updateRecord: string;
  updater: string;
  installed: string;
  configuration: string;
  backups: string;
  logs: string;
  stdoutLog: string;
  stderrLog: string;
  command: string;
};

export function servicePaths(
  homeDirectory: string,
  pathApi: Path.Path,
): ServicePaths {
  return {
    ...servicePathsAt(
      pathApi.join(homeDirectory, '.local/share/porcelain/service'),
      pathApi,
    ),
    command: pathApi.join(homeDirectory, '.local/bin/porcelain'),
  };
}

export function servicePathsAt(
  root: string,
  pathApi: Path.Path,
): Omit<ServicePaths, 'command'> {
  const logs = pathApi.join(root, 'logs');
  return {
    root,
    runtime: pathApi.join(root, 'runtime'),
    nextRuntime: pathApi.join(root, 'runtime.next'),
    previousRuntime: pathApi.join(root, 'runtime.previous'),
    updateJournal: pathApi.join(root, 'update.json'),
    rollbackJournal: pathApi.join(root, 'rollback.json'),
    updateRecord: pathApi.join(root, 'update-record.json'),
    updater: pathApi.join(root, 'updater'),
    installed: pathApi.join(root, 'installed.json'),
    configuration: pathApi.join(root, 'config.json'),
    backups: pathApi.join(root, 'database-backups'),
    logs,
    stdoutLog: pathApi.join(logs, 'stdout.log'),
    stderrLog: pathApi.join(logs, 'stderr.log'),
  };
}
