import {
  buildIsolatedServer,
  temporaryServerBuild,
} from '@porcelain/server/kit/sandbox';

export const serverBuildVariable = 'PORCELAIN_E2E_SERVER_BUILD';

export function serverBuild(): string {
  const folder = process.env[serverBuildVariable];
  if (folder === undefined)
    throw new Error('The server build must be ready before any worker starts.');
  return folder;
}

export default async function globalSetup() {
  if (process.env[serverBuildVariable] !== undefined) return;
  const build = await temporaryServerBuild();
  process.env[serverBuildVariable] = build.folder;
  return build.remove;
}

if (import.meta.main) await buildIsolatedServer(serverBuild());
