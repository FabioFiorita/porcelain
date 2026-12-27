import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite-plus';

const STARTUP_GZIP_BYTES = 1_000_000;
const WORKER_BYTES = 100_000;

const kilobytes = (bytes: number) => `${Math.round(bytes / 1000)} kB`;

export function bundleBudget(): Plugin {
  return {
    name: 'porcelain-bundle-budget',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const startup = new Set<string>();
        const visit = (fileName: string) => {
          const output = bundle[fileName];
          if (output?.type !== 'chunk' || startup.has(fileName)) return;
          startup.add(fileName);
          output.imports.forEach(visit);
        };
        let startupBytes = 0;
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk') {
            if (output.isEntry) visit(output.fileName);
            continue;
          }
          const bytes = Buffer.byteLength(output.source);
          if (/worker-[^/]*\.js$/.test(output.fileName) && bytes > WORKER_BYTES)
            this.error(
              `${output.fileName} is ${kilobytes(bytes)} and may be ${kilobytes(WORKER_BYTES)}. Every diff waits for this file, and several workers keep a copy in memory, so load what they rarely need with import() and keep worker.format at 'es'. Raise WORKER_BYTES only for code every diff needs.`,
            );
        }
        for (const fileName of startup) {
          const output = bundle[fileName];
          if (output?.type === 'chunk')
            startupBytes += gzipSync(output.code).byteLength;
        }
        if (startupBytes > STARTUP_GZIP_BYTES)
          this.error(
            `The app loads ${kilobytes(startupBytes)} of compressed code before it shows anything, over the ${kilobytes(STARTUP_GZIP_BYTES)} budget. A phone on a slow link waits for all of it, so move new code behind lazy() or a route. Raise STARTUP_GZIP_BYTES only for code every page needs. Files: ${[...startup].join(', ')}`,
          );
        this.info(
          `The app starts with ${kilobytes(startupBytes)} of compressed code (budget ${kilobytes(STARTUP_GZIP_BYTES)}).`,
        );
      },
    },
  };
}
