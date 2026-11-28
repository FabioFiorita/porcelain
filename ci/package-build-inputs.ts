import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['./scripts/build-package.ts'],
  bundle: true,
  format: 'esm',
  metafile: true,
  platform: 'node',
  write: false,
  plugins: [
    {
      name: 'workspace-build-inputs',
      setup(context) {
        context.onResolve({ filter: /^[^./]/ }, ({ path }) =>
          path.startsWith('@porcelain/') ? undefined : { path, external: true },
        );
      },
    },
  ],
});

const sources = Object.keys(result.metafile.inputs);
const workspaceManifests = sources.flatMap((source) => {
  const workspace = /^(?:(?:apps|packages)\/[^/]+)(?=\/)/.exec(source)?.[0];
  return workspace === undefined ? [] : [`${workspace}/package.json`];
});

export const packageBuildInputs = new Set([...sources, ...workspaceManifests]);

if (import.meta.main) process.stdout.write(sources.join('\0'));
