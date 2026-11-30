import { createWorktreeConnection } from '@porcelain/client/transport';
import { Layer } from 'effect';
import { AtomRegistry } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import {
  demoBaseRef,
  demoProjectId,
  demoRemote,
  demoWorktreeId,
} from '../../../shared/adapters/demo-data';
import { createDemoTransport } from '../../../shared/adapters/demo-transport';
import { chunkState } from '../rules/diff-page';
import { changePageDiffs } from './review';

it('retries a failed Branch patch and shows the diff when the request succeeds', async () => {
  const send = createDemoTransport();
  const scope = { projectId: demoProjectId, worktreeId: demoWorktreeId };
  let patchReads = 0;
  const { connection, close } = createWorktreeConnection(
    {
      environmentId: demoRemote.environmentId,
      timeoutMs: 2_000,
      transport: (path, init) => {
        if (path.endsWith('/branch-changes/diffs')) {
          patchReads += 1;
          if (patchReads === 1)
            return Promise.resolve(Response.json({}, { status: 500 }));
        }
        return send(path, init);
      },
    },
    undefined,
    Layer.empty,
  );
  const registry = AtomRegistry.make();
  const key = 'src/welcome.ts';
  const query = changePageDiffs({
    workspace: { connection, scope },
    comparison: { kind: 'branch', base: demoBaseRef },
    keys: [key],
  });
  const stop = registry.mount(query);
  const state = () =>
    chunkState(registry.get(query), key, () => registry.set(query, undefined));
  try {
    await expect.poll(() => state().kind).toBe('failed');
    const failed = state();
    if (failed.kind !== 'failed') throw new Error('Expected Retry');
    expect(patchReads).toBe(1);
    failed.retry();
    await expect.poll(() => patchReads).toBe(2);
    await expect
      .poll(() => {
        const recovered = state();
        return recovered.kind === 'lines'
          ? recovered.lines.find((line) => line.newLine === 2)?.text
          : undefined;
      })
      .toBe('  return `Hello, ${name}!`;');
  } finally {
    stop();
    registry.dispose();
    await close();
  }
});
