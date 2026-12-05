import { Schema } from 'effect';
import { spawn } from 'node:child_process';
import {
  chmod,
  cp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parseAllDocuments } from 'yaml';
import { LAN_DISCLOSURE } from '../apps/server/src/cli/lan-disclosure.ts';
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const packageOutput = join(repositoryRoot, 'dist-porcelain');
const binSource = `#!/usr/bin/env node
import '../server/src/cli/main.mjs';
`;
const packageJsonSchema = Schema.Struct({
  version: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  license: Schema.optional(Schema.String),
  author: Schema.optional(
    Schema.Union([
      Schema.String,
      Schema.Struct({
        name: Schema.optional(Schema.String),
        email: Schema.optional(Schema.String),
      }),
    ]),
  ),
  repository: Schema.optional(Schema.Unknown),
  bugs: Schema.optional(Schema.Unknown),
  homepage: Schema.optional(Schema.String),
  engines: Schema.optional(
    Schema.Struct({
      node: Schema.optional(Schema.String),
    }),
  ),
  dependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
const releasePackageSchema = Schema.Struct({
  ...packageJsonSchema.fields,
  version: Schema.NonEmptyString,
  description: Schema.NonEmptyString,
  engines: Schema.Struct({ node: Schema.NonEmptyString }),
});
type PackageJson = typeof packageJsonSchema.Type;
const lockfileSchema = Schema.Struct({
  importers: Schema.Record(
    Schema.String,
    Schema.Struct({
      dependencies: Schema.optional(
        Schema.Record(Schema.String, Schema.Struct({ version: Schema.String })),
      ),
    }),
  ),
  snapshots: Schema.Record(
    Schema.String,
    Schema.Struct({
      dependencies: Schema.optional(
        Schema.Record(Schema.String, Schema.String),
      ),
    }),
  ),
});
const isEffectPackage = (name: string) =>
  name === 'effect' || name.startsWith('@effect/');

export function pinEffectRuntimeDependencies(
  source: string,
  dependencies: Record<string, string>,
): Record<string, string> {
  const document = parseAllDocuments(source).at(-1);
  if (document === undefined)
    throw new Error('The package requires pnpm-lock.yaml');
  const parseError = document.errors[0];
  if (parseError !== undefined)
    throw new Error(`Invalid pnpm-lock.yaml: ${parseError.message}`, {
      cause: parseError,
    });
  let lockfile: typeof lockfileSchema.Type;
  try {
    lockfile = Schema.decodeUnknownSync(lockfileSchema)(document.toJS());
  } catch (cause) {
    throw new Error(
      'Invalid pnpm-lock.yaml: expected runtime importers and snapshots',
      { cause },
    );
  }
  const pins: Record<string, string> = {};
  const visited = new Set<string>();
  const visit = (name: string, reference: string | undefined): void => {
    const version = reference?.split('(')[0];
    if (
      version === undefined ||
      !/^\d+\.\d+\.\d+(?:-[\da-zA-Z.-]+)?$/.test(version)
    )
      throw new Error(
        `Missing exact runtime version for ${name} in pnpm-lock.yaml`,
      );
    if (pins[name] !== undefined && pins[name] !== version)
      throw new Error(
        `Conflicting runtime versions for ${name} in pnpm-lock.yaml`,
      );
    pins[name] = version;
    const key = `${name}@${reference}`;
    if (visited.has(key)) return;
    visited.add(key);
    const snapshot = lockfile.snapshots[key];
    if (snapshot === undefined)
      throw new Error(`Missing runtime snapshot ${key} in pnpm-lock.yaml`);
    for (const [child, locked] of Object.entries(snapshot.dependencies ?? {}))
      if (isEffectPackage(child)) visit(child, locked);
  };
  for (const name of Object.keys(dependencies))
    if (isEffectPackage(name))
      visit(
        name,
        lockfile.importers['apps/server']?.dependencies?.[name]?.version,
      );
  return { ...dependencies, ...pins };
}
function pnpmCommand(): string {
  return process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
}
async function runCommand(command: string, args: readonly string[]) {
  await new Promise<void>((resolveCommand, rejectCommand) => {
    const child = spawn(command, args, {
      cwd: repositoryRoot,
      stdio: 'inherit',
    });
    child.once('error', rejectCommand);
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolveCommand();
        return;
      }
      rejectCommand(
        new Error(
          signal
            ? `${command} terminated by ${signal}`
            : `${command} exited with status ${code ?? 'unknown'}`,
        ),
      );
    });
  });
}
async function requiredFile(path: string): Promise<void> {
  try {
    const metadata = await stat(path);
    if (!metadata.isFile()) throw new Error('not a file');
  } catch {
    throw new Error(`Required packaging input is missing: ${path}`);
  }
}
async function requiredDirectory(path: string): Promise<void> {
  try {
    const metadata = await stat(path);
    if (!metadata.isDirectory()) throw new Error('not a directory');
  } catch {
    throw new Error(`Required packaging input is missing: ${path}`);
  }
}
async function readJson(path: string): Promise<PackageJson> {
  return Schema.decodeUnknownSync(packageJsonSchema)(
    JSON.parse(await readFile(path, 'utf8')),
  );
}
async function buildWeb(webOutput: string): Promise<void> {
  await runCommand(pnpmCommand(), [
    '--filter',
    '@porcelain/web',
    'exec',
    'tsc',
    '--noEmit',
  ]);
  await runCommand(pnpmCommand(), [
    '--filter',
    '@porcelain/web',
    'exec',
    'vp',
    'build',
    '--outDir',
    webOutput,
    '--emptyOutDir',
  ]);
}
async function buildServer(
  serverOutput: string,
  externalDependencies: readonly string[],
): Promise<void> {
  const serverSource = dirname(dirname(serverOutput));
  const entries = [
    [join(repositoryRoot, 'scripts/server.ts'), serverOutput],
    [
      join(repositoryRoot, 'apps/server/src/bootstrap/watch-host.ts'),
      join(serverSource, 'bootstrap/watch-host.mjs'),
    ],
  ] as const;
  for (const [entryPoint, outfile] of entries) {
    await mkdir(dirname(outfile), { recursive: true });
    await build({
      entryPoints: [entryPoint],
      outfile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node24',
      external: [...externalDependencies],
      sourcemap: false,
      logLevel: 'info',
    });
  }
}
export function packageReadme(version: string): string {
  const lanNotice = `${LAN_DISCLOSURE.details} Configure Tailscale with \`${LAN_DISCLOSURE.tailscaleCommand}\`.`;
  return `# @fabiofiorita/porcelain (${version})

The Porcelain server and bundled web app for a plain Node installation. A
fresh, read-only agent writes a Walkthrough of what your coding agent changed,
through the Claude Code or Codex CLI signed in on this machine.

## Quick start

The host needs Node 24 (24.20+) or Node 26 (26.13+), Git, and the file watcher supported on its platform. Official Node 26 binaries on Linux also need the distribution’s \`libatomic\` runtime.

\`\`\`sh
npx @fabiofiorita/porcelain@latest serve
\`\`\`

To connect from another device on the local network, use \`serve --lan\`.
**${LAN_DISCLOSURE.heading}** ${lanNotice}

\`\`\`sh
npx @fabiofiorita/porcelain@latest serve --lan
\`\`\`

\`\`\`sh
# Install this exact CLI version as a user service (Linux):
npx @fabiofiorita/porcelain@latest service install

# Update the installed service to the newest published version:
porcelain service update
\`\`\`

State lives in \`~/.porcelain/\`; pass \`--data-directory\` to keep it somewhere
else. Use \`npx @fabiofiorita/porcelain@latest serve --help\` for all options.

To pair a browser, open the address the server prints. Run the pairing command
shown there on the server machine, using
\`npx @fabiofiorita/porcelain@latest pair\` in place of \`porcelain pair\` if you
started the server with \`npx\`. Open the single-use link on the device you want
to pair. The command uses the browser's address so the device can reach the
server. Run \`devices\` to list paired devices and \`revoke <id>\` to unpair one,
using the same CLI prefix as for \`pair\`.

## Background service

\`porcelain service install|status|update|recover|uninstall\` manages a systemd
user service on Linux. Install persists the invoked package version outside the
npx cache and writes a \`porcelain\` command to \`~/.local/bin\` that runs it; it
prints how to add that folder to \`PATH\` when it is missing, and leaves alone a
\`porcelain\` there that it did not write.

\`porcelain service update\` installs the newest published version through the
same updater as Settings → Update, waits for it to finish and says whether it
updated, was already current or failed. \`npx @fabiofiorita/porcelain@<version>
service update\` installs that exact version instead.

\`porcelain share lan on\` shares the service over unencrypted HTTP on the
local network. ${lanNotice}
If LAN starts listening after startup, systemd writes the warning to
\`~/.local/share/porcelain/service/logs/stdout.log\`. Run \`porcelain share\`
to see the sharing status and warning in your terminal. Sharing is kept in the
data directory, so it survives restarts and updates.

The service writes its output to \`stdout.log\` and \`stderr.log\` in
\`~/.local/share/porcelain/service/logs\`. Each stays under 5 MiB: when one
fills up, its most recent lines move to a \`.1\` file beside it and it starts
over.

Updates stop the service and back up SQLite before the new runtime can migrate
it. An older CLI refuses to replace a newer runtime unless
\`service update --allow-downgrade\` is explicit. Uninstall removes the
service, the runtime and the \`porcelain\` command while retaining data,
configuration, logs and database backups. Run service commands as the regular
user, never with sudo.

## When it is slow or disconnects

The server keeps a trace of its requests, slow work, warnings, errors and
event-loop stalls in \`<data directory>/logs/server.trace.ndjson\`, kept under
5 MiB the same way as the service logs. Summarize it, even while the server is
stopped:

\`\`\`sh
porcelain trace summary --since 30m
\`\`\`

The file stays on this machine; it records route templates and timings, never
request bodies, file contents or credentials. Attach it to a bug report when
asked.

## Repository development

\`\`\`sh
pnpm build:package

# Inspect the exact publishable archive:
cd dist-porcelain && npm pack
\`\`\`

\`dist-porcelain/\` is generated from a completed web and server build. Do not
edit it by hand.
`;
}
export async function buildPackage(): Promise<string> {
  const rootPackage = Schema.decodeUnknownSync(releasePackageSchema)(
    await readJson(join(repositoryRoot, 'package.json')),
  );
  const serverPackage = await readJson(
    join(repositoryRoot, 'apps/server/package.json'),
  );
  const migrations = join(repositoryRoot, 'packages/storage/drizzle');
  for (const input of [
    join(repositoryRoot, 'apps/web/index.html'),
    join(migrations, 'meta/_journal.json'),
  ])
    await requiredFile(input);
  await requiredDirectory(join(migrations, 'meta'));

  const dependencies = pinEffectRuntimeDependencies(
    await readFile(join(repositoryRoot, 'pnpm-lock.yaml'), 'utf8'),
    Object.fromEntries(
      Object.entries(serverPackage.dependencies ?? {}).filter(
        ([, version]) => !version.startsWith('workspace:'),
      ),
    ),
  );

  await rm(packageOutput, { recursive: true, force: true });
  await mkdir(packageOutput, { recursive: true });

  const webOutput = join(packageOutput, 'web/dist');
  const serverOutput = join(packageOutput, 'server/src/cli/main.mjs');
  await buildWeb(webOutput);
  await requiredFile(join(webOutput, 'index.html'));
  await buildServer(serverOutput, Object.keys(dependencies));
  await cp(migrations, join(packageOutput, 'server/drizzle'), {
    recursive: true,
  });

  const packageJson = {
    name: '@fabiofiorita/porcelain',
    version: rootPackage.version,
    description: rootPackage.description,
    license: rootPackage.license ?? 'MIT',
    ...(rootPackage.author === undefined ? {} : { author: rootPackage.author }),
    ...(rootPackage.repository === undefined
      ? {}
      : { repository: rootPackage.repository }),
    ...(rootPackage.bugs === undefined ? {} : { bugs: rootPackage.bugs }),
    ...(rootPackage.homepage === undefined
      ? {}
      : { homepage: rootPackage.homepage }),
    type: 'module',
    engines: rootPackage.engines,
    bin: { porcelain: 'bin/porcelain.js' },
    files: ['bin', 'server', 'web', 'README.md', 'LICENSE'],
    dependencies,
    publishConfig: { access: 'public' },
  };
  await mkdir(join(packageOutput, 'bin'), { recursive: true });
  await writeFile(join(packageOutput, 'bin/porcelain.js'), binSource, {
    mode: 0o755,
  });
  await chmod(join(packageOutput, 'bin/porcelain.js'), 0o755);
  await writeFile(
    join(packageOutput, 'package.json'),
    `${JSON.stringify(packageJson, null, 2)}\n`,
  );
  await writeFile(
    join(packageOutput, 'README.md'),
    packageReadme(packageJson.version),
  );
  await cp(join(repositoryRoot, 'LICENSE'), join(packageOutput, 'LICENSE'));

  return packageOutput;
}
if (import.meta.main) {
  try {
    const output = await buildPackage();
    process.stdout.write(`Built ${output}\n`);
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'Package build failed'}\n`,
    );
    process.exitCode = 1;
  }
}
