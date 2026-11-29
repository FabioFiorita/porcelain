import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vite-plus/test';
import { readPackageBuildGraph } from './package-build-inputs.ts';

it('names the entry file and the broken import in an unreadable package graph', async () => {
  const root = await mkdtemp(join(temporaryRoot, 'porcelain-package-inputs-'));
  try {
    await mkdir(join(root, 'scripts'));
    await writeFile(
      join(root, 'scripts/build-package.ts'),
      "import './missing-disclosure.ts';\n",
    );
    await expect(readPackageBuildGraph(root)).rejects.toThrow(
      /Could not trace package build inputs from \.\/scripts\/build-package\.ts:[\s\S]*missing-disclosure\.ts/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
