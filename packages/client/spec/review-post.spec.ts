import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vite-plus/test';
import {
  commentCommands,
  commentReviewPost,
} from '../src/features/comments/index.ts';
import { clientFixtures, readClientAtom } from './kit/client-fixture.ts';

const create = clientFixtures();

it('keeps watching the review it sends after memory is reclaimed', async () => {
  const { connection, registry } = create(() =>
    Promise.reject(new TypeError('Failed to fetch')),
  );
  const selection = {
    connection,
    scope: { projectId: 'project', worktreeId: '0'.repeat(32) },
  };
  const view = commentReviewPost(selection);
  const stop = registry.mount(view);
  try {
    registry.get(view);
    setFlagsFromString('--expose-gc');
    await runInNewContext("gc({ type: 'major', execution: 'async' })");
    const { publish } = commentCommands(selection);
    registry.set(publish, {
      pullRequest: { owner: 'o', repo: 'r', number: 7 },
      comparison: {
        headOid: 'a'.repeat(40),
        baseRef: 'main',
        mergeBaseOid: 'b'.repeat(40),
      },
      verdict: 'approve',
      summary: '',
      bodies: {},
    });
    expect(registry.get(view).pending).toBe(true);
    await expect(readClientAtom(registry, publish)).rejects.toBeDefined();
    expect(registry.get(view).failure).toBeDefined();
  } finally {
    stop();
  }
});
