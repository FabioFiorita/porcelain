import { join } from 'node:path';
import {
  DEFAULT_DATA_DIRECTORY_NAME,
  type ServerSettings,
} from './server-settings.ts';

const shellArgument = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

export function agentCommand(
  settings: Pick<
    ServerSettings,
    'dataDirectory' | 'projectHome' | 'serviceLogDirectory'
  >,
  version: string | undefined,
): string {
  const program =
    settings.serviceLogDirectory !== undefined || version === undefined
      ? 'porcelain'
      : `npx --yes @fabiofiorita/porcelain@${version}`;
  return settings.dataDirectory ===
    join(settings.projectHome, DEFAULT_DATA_DIRECTORY_NAME)
    ? program
    : `${program} --data-directory ${shellArgument(settings.dataDirectory)}`;
}
