import { fileURLToPath } from 'node:url';

const entry = './scripts/build-package.ts';

export async function readPackageBuildGraph(
  repository = fileURLToPath(new URL('../', import.meta.url)),
) {
  try {
    const { build } = await import('esbuild');
    const result = await build({
      absWorkingDir: repository,
      entryPoints: [entry],
      logLevel: 'silent',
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
              path.startsWith('@porcelain/')
                ? undefined
                : { path, external: true },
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

    return { sources, inputs: new Set([...sources, ...workspaceManifests]) };
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(
      `Could not trace package build inputs from ${entry}: ${detail}`,
      { cause },
    );
  }
}

if (import.meta.main) {
  const { sources } = await readPackageBuildGraph();
  process.stdout.write(sources.join('\0'));
}
