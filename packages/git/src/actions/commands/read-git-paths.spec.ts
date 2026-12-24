import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vite-plus/test';
import { gitLimits } from '../../../spec/fixtures/git-limits.ts';
import { gitWrite } from '../../shared/commands/run-git.ts';
import { readGitPaths } from './read-git-paths.ts';

it('finds each Git file of a checkout whose folder name has a line break', async () => {
  const root = realpathSync(mkdtempSync(join(temporaryRoot, 'git-paths-')));
  const checkout = join(root, 'two\nlines');
  try {
    execFileSync('git', ['init', '-q', checkout]);
    const paths = await Effect.runPromise(
      readGitPaths(
        {
          limits: gitLimits,
          execute: (args) => gitWrite(checkout, args, gitLimits, {}),
        },
        ['MERGE_HEAD', 'index.lock'],
      ).pipe(Effect.provide(NodeServices.layer)),
    );
    expect(paths).toEqual([
      join(checkout, '.git/MERGE_HEAD'),
      join(checkout, '.git/index.lock'),
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
